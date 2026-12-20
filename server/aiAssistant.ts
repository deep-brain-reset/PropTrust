import { getAdminDb, writeAuditLog } from './firebaseAdmin.js'
import { SERVER_PLANS } from './billingCatalog.js'
import type { BillingPlanId } from '../src/types/domain.js'

export interface AiQuotaResult {
  allowed: boolean
  used: number
  limit: number
  remaining: number
  reason?: string
}

export interface PropertyDraftInput {
  propertyType: string
  operation: 'sale' | 'rent' | 'temporary'
  neighborhood: string
  city: string
  rooms: number
  bedrooms: number
  bathrooms: number
  areaM2: number
  currency: 'USD' | 'ARS'
  price: number
  expenses?: number
  amenities?: string[]
  notes?: string
}

export interface InconsistencyFlag {
  severity: 'info' | 'warning'
  field: string
  message: string
}

// Guardrail: reject prompts asking to judge/score/filter people (fair housing & Ley 25.326 compliance)
const FORBIDDEN_ELIGIBILITY_PATTERNS = [
  /elegibilidad\s+de\s+(inquilino|persona|cliente)/i,
  /descartar\s+(inquilino|postulante|persona)/i,
  /filtrar\s+por\s+(edad|nacionalidad|hijos|mascotas|genero|religion|garantia)/i,
  /calificar\s+persona/i,
  /aprobar\s+inquilino/i,
]

export function checkSafetyGuardrails(text: string): { safe: boolean; reason?: string } {
  const maxChars = Number(process.env.AI_MAX_INPUT_CHARS || '2400')
  if (text.length > maxChars) {
    return { safe: false, reason: `El texto supera el límite permitido de ${maxChars} caracteres.` }
  }
  for (const pattern of FORBIDDEN_ELIGIBILITY_PATTERNS) {
    if (pattern.test(text)) {
      return {
        safe: false,
        reason:
          'PropTrust IA no evalúa ni decide la elegibilidad de personas. Solo asiste en redacción editable, clasificación y control de calidad del aviso.',
      }
    }
  }
  return { safe: true }
}

/**
 * Enforces both per-user monthly quota (by plan + purchased AI credits) and global daily call cap.
 */
export async function consumeAiQuota(uid: string, planId: BillingPlanId): Promise<AiQuotaResult> {
  const db = getAdminDb()
  const now = new Date()
  const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const dayKey = now.toISOString().slice(0, 10)
  const dailyMax = Number(process.env.AI_DAILY_MAX_CALLS || '250')

  const userUsageRef = db.collection('aiUsage').doc(`${uid}_${monthKey}`)
  const globalUsageRef = db.collection('aiUsage').doc(`global_${dayKey}`)
  const userRef = db.collection('users').doc(uid)

  return db.runTransaction(async (tx) => {
    const [userUsageSnap, globalSnap, userSnap] = await Promise.all([
      tx.get(userUsageRef),
      tx.get(globalUsageRef),
      tx.get(userRef),
    ])

    const extraCredits = Number(userSnap.data()?.aiExtraCredits || 0)
    const baseLimit = SERVER_PLANS[planId]?.monthlyAiQuota ?? SERVER_PLANS.owner_free.monthlyAiQuota
    const totalLimit = baseLimit + extraCredits
    const used = Number(userUsageSnap.data()?.count || 0)
    const globalUsed = Number(globalSnap.data()?.count || 0)

    if (globalUsed >= dailyMax) {
      return {
        allowed: false,
        used,
        limit: totalLimit,
        remaining: Math.max(0, totalLimit - used),
        reason: 'Se alcanzó el tope diario global de uso de IA para controlar costos.',
      }
    }

    if (used >= totalLimit) {
      return {
        allowed: false,
        used,
        limit: totalLimit,
        remaining: 0,
        reason: `Alcanzaste tu cuota mensual de ${totalLimit} usos de IA.`,
      }
    }

    const nextUsed = used + 1
    tx.set(
      userUsageRef,
      {
        uid,
        monthKey,
        count: nextUsed,
        limit: totalLimit,
        updatedAt: now.toISOString(),
      },
      { merge: true },
    )
    tx.set(
      globalUsageRef,
      {
        scope: 'global',
        dayKey,
        count: globalUsed + 1,
        dailyMax,
        updatedAt: now.toISOString(),
      },
      { merge: true },
    )

    return {
      allowed: true,
      used: nextUsed,
      limit: totalLimit,
      remaining: Math.max(0, totalLimit - nextUsed),
    }
  })
}

/**
 * Deterministic inconsistency checker for Argentine CABA real estate listings.
 * Always runs locally (US$0) and never invents verifications.
 */
export function detectPropertyInconsistencies(input: {
  title: string
  description: string
  operation: 'sale' | 'rent' | 'temporary'
  currency: 'USD' | 'ARS'
  price: number
  areaM2: number
  rooms: number
  bedrooms: number
  bathrooms: number
  expenses?: number
  neighborhood: string
}): InconsistencyFlag[] {
  const flags: InconsistencyFlag[] = []

  if (input.bedrooms > input.rooms) {
    flags.push({
      severity: 'warning',
      field: 'bedrooms',
      message: 'La cantidad de dormitorios supera la cantidad total de ambientes.',
    })
  }

  if (input.areaM2 > 0 && input.rooms > 0 && input.areaM2 / input.rooms < 10) {
    flags.push({
      severity: 'warning',
      field: 'areaM2',
      message: `La relación superficie/ambientes (${Math.round(input.areaM2 / input.rooms)} m²/amb.) parece inusualmente baja. Verificá los m² totales.`,
    })
  }

  if (input.operation === 'sale' && input.currency === 'USD' && input.areaM2 > 0) {
    const usdPerM2 = input.price / input.areaM2
    if (usdPerM2 < 700 || usdPerM2 > 9500) {
      flags.push({
        severity: 'warning',
        field: 'price',
        message: `El valor estimado por m² (USD ${Math.round(usdPerM2).toLocaleString('es-AR')}/m²) está fuera del rango habitual de CABA. Revisá moneda, precio o superficie.`,
      })
    }
  }

  if (input.operation === 'rent' && input.expenses == null) {
    flags.push({
      severity: 'info',
      field: 'expenses',
      message: 'Informar las expensas estimadas mejora la transparencia y el Property Score preliminar.',
    })
  }

  const combinedText = `${input.title} ${input.description}`
  if (/(\+?\d[\d\s-]{7,}\d|@[\w.-]+\.\w{2,}|wa\.me|whatsapp)/i.test(combinedText)) {
    flags.push({
      severity: 'warning',
      field: 'description',
      message: 'Detectamos posibles datos de contacto directos (teléfono, WhatsApp o email) en la descripción pública. Recomendamos canalizar consultas vía PropTrust para cuidar tu privacidad.',
    })
  }

  if (/(verificad[oa]\s+por\s+proptrust|100%\s+garantizad|escritura\s+verificada)/i.test(combinedText)) {
    flags.push({
      severity: 'warning',
      field: 'description',
      message: 'Evitá afirmar verificaciones de plataforma en el texto: las insignias de verificación las asigna únicamente el proceso controlado de PropTrust.',
    })
  }

  if (input.description.trim().length < 40) {
    flags.push({
      severity: 'info',
      field: 'description',
      message: 'Una descripción de al menos 40 caracteres sobre distribución, luminosidad y estado ayuda a generar mejores consultas.',
    })
  }

  return flags
}

async function callGeminiText(prompt: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return null

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 450,
      },
    }),
  })

  if (!res.ok) return null
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
  return text || null
}

function stripForbiddenClaims(text: string): string {
  return text.replace(/verificad[oa]\s+por\s+proptrust/gi, 'publicado en PropTrust')
}

export async function generateEditablePropertyCopy(
  uid: string,
  planId: BillingPlanId,
  input: PropertyDraftInput,
) {
  const safety = checkSafetyGuardrails(JSON.stringify(input))
  if (!safety.safe) {
    throw new Error(safety.reason)
  }

  const quota = await consumeAiQuota(uid, planId)
  if (!quota.allowed) {
    throw new Error(quota.reason || 'Cuota de IA alcanzada.')
  }

  const opLabel = input.operation === 'sale' ? 'Venta' : input.operation === 'rent' ? 'Alquiler' : 'Alquiler temporario'
  const amenitiesText = (input.amenities || []).filter(Boolean).join(', ')

  const prompt = [
    'Sos un asistente editorial para un marketplace inmobiliario en Argentina (PropTrust).',
    'Redactá una propuesta EDITABLE en español rioplatense claro, sobrio y honesto.',
    'REGLAS ESTRICTAS:',
    '- NO inventes datos ni amenities que no estén en el input.',
    '- NO afirmes que la propiedad o el anunciante están "verificados".',
    '- NO incluyas teléfonos, direcciones exactas ni correos.',
    'Devolvé JSON válido con claves: "suggestedTitle" (máx 90 chars), "suggestedDescription" (2 párrafos breves), "suggestedTags" (array de máx 5 strings).',
    `Datos: ${JSON.stringify({ ...input, opLabel, amenitiesText })}`,
  ].join('\n')

  const rawGemini = await callGeminiText(prompt)
  let suggestedTitle = `${input.propertyType} ${input.rooms} amb. en ${input.neighborhood} (${opLabel})`
  let suggestedDescription = `${input.propertyType} de ${input.rooms} ambientes (${input.bedrooms} dormitorio${input.bedrooms === 1 ? '' : 's'}, ${input.bathrooms} baño${input.bathrooms === 1 ? '' : 's'}) con ${input.areaM2} m² totales en ${input.neighborhood}, ${input.city}. Valor publicado: ${input.currency} ${input.price.toLocaleString('es-AR')}${input.expenses ? ` · Expensas estimadas: ARS ${input.expenses.toLocaleString('es-AR')}` : ''}.\n\n${amenitiesText ? `Características informadas: ${amenitiesText}. ` : ''}${input.notes ? `${input.notes.trim()} ` : ''}Borrador sugerido para revisar y editar antes de publicar.`
  let suggestedTags = [opLabel, input.propertyType, input.neighborhood, `${input.rooms} ambientes`].filter(Boolean)
  let providerMode: 'gemini' | 'local_fallback' = 'local_fallback'

  if (rawGemini) {
    try {
      const cleaned = rawGemini.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
      const parsed = JSON.parse(cleaned) as {
        suggestedTitle?: string
        suggestedDescription?: string
        suggestedTags?: string[]
      }
      if (parsed.suggestedTitle) suggestedTitle = stripForbiddenClaims(parsed.suggestedTitle).slice(0, 120)
      if (parsed.suggestedDescription) {
        suggestedDescription = stripForbiddenClaims(parsed.suggestedDescription).slice(0, 2500)
      }
      if (Array.isArray(parsed.suggestedTags)) {
        suggestedTags = parsed.suggestedTags.map(String).slice(0, 6)
      }
      providerMode = 'gemini'
    } catch {
      // Keep clean local fallback if model returned non-JSON
    }
  }

  const inconsistencies = detectPropertyInconsistencies({
    title: suggestedTitle,
    description: suggestedDescription,
    operation: input.operation,
    currency: input.currency,
    price: input.price,
    areaM2: input.areaM2,
    rooms: input.rooms,
    bedrooms: input.bedrooms,
    bathrooms: input.bathrooms,
    expenses: input.expenses,
    neighborhood: input.neighborhood,
  })

  await writeAuditLog({
    actorId: uid,
    action: 'ai.property_copy',
    targetType: 'aiUsage',
    targetId: uid,
    metadata: { providerMode, used: quota.used, limit: quota.limit },
  })

  return {
    providerMode,
    editable: true,
    disclaimer: 'Borrador sugerido por IA. Revisalo y editalo antes de publicar; nunca sustituye verificación documental.',
    suggestedTitle,
    suggestedDescription,
    suggestedTags,
    inconsistencies,
    quota,
  }
}

export async function generateCrmCommercialReply(
  uid: string,
  planId: BillingPlanId,
  input: {
    propertyTitle: string
    requesterName: string
    leadMessage: string
    stage: string
  },
) {
  const safety = checkSafetyGuardrails(`${input.propertyTitle} ${input.leadMessage}`)
  if (!safety.safe) {
    throw new Error(safety.reason)
  }

  const quota = await consumeAiQuota(uid, planId)
  if (!quota.allowed) {
    throw new Error(quota.reason || 'Cuota de IA alcanzada.')
  }

  const prompt = [
    'Sos asistente comercial de una inmobiliaria/propietario en Argentina.',
    'Redactá una respuesta breve, cordial y profesional (máx 5 líneas) para responder una consulta sobre una propiedad.',
    'No prometas aprobaciones, no evalúes solvencia ni condiciones personales del consultante.',
    `Propiedad: ${input.propertyTitle}. Consultante: ${input.requesterName}. Etapa: ${input.stage}. Mensaje: ${input.leadMessage}`,
  ].join('\n')

  const rawGemini = await callGeminiText(prompt)
  const providerMode: 'gemini' | 'local_fallback' = rawGemini ? 'gemini' : 'local_fallback'
  const suggestedReply = rawGemini
    ? stripForbiddenClaims(rawGemini).slice(0, 1200)
    : `Hola ${input.requesterName}, gracias por tu consulta sobre "${input.propertyTitle}". La propiedad se encuentra disponible para coordinar una visita y responder tus dudas sobre expensas, documentación y condiciones. ¿Qué días y horarios te resultan más cómodos esta semana?`

  await writeAuditLog({
    actorId: uid,
    action: 'ai.crm_assist',
    targetType: 'aiUsage',
    targetId: uid,
    metadata: { providerMode, used: quota.used, limit: quota.limit },
  })

  return {
    providerMode,
    editable: true,
    suggestedReply,
    quota,
  }
}
