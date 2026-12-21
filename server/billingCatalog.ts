import type { BillingPlanId } from '../src/types/domain.js'

export interface ServerPlanDefinition {
  id: BillingPlanId
  name: string
  audience: string
  monthlyPriceArs: number
  currency: 'ARS'
  maxActiveProperties: number
  maxMonthlyProposals: number | null // null = unlimited
  maxTeamMembers: number
  monthlyAiQuota: number
  recurring: boolean
  features: string[]
}

export type AddonId = 'pack_featured_boost' | 'pack_ai_credits'

export interface ServerAddonDefinition {
  id: AddonId
  name: string
  description: string
  priceArs: number
  currency: 'ARS'
  durationDays?: number
  aiCreditsGranted?: number
}

/**
 * Authoritative server-side pricing catalog in ARS.
 * Client requests NEVER determine prices or currencies.
 * NOTE: Commercial prices are launch proposals pending Martín's final approval before live mode.
 */
export const SERVER_PLANS: Record<BillingPlanId, ServerPlanDefinition> = {
  owner_free: {
    id: 'owner_free',
    name: 'Dueño',
    audience: 'Propietarios particulares',
    monthlyPriceArs: 0,
    currency: 'ARS',
    maxActiveProperties: 2,
    maxMonthlyProposals: 0,
    maxTeamMembers: 1,
    monthlyAiQuota: 5,
    recurring: false,
    features: [
      'Hasta 2 publicaciones activas sin costo',
      'Recepción de consultas y agenda de visitas',
      'Recibir y comparar propuestas de inmobiliarias',
      'Property Score preliminar transparente',
      '5 asistencias de IA por mes para redactar avisos',
    ],
  },
  agency_basic: {
    id: 'agency_basic',
    name: 'Agency Basic',
    audience: 'Corredores independientes e inmobiliarias chicas',
    monthlyPriceArs: 39900,
    currency: 'ARS',
    maxActiveProperties: 25,
    maxMonthlyProposals: 15,
    maxTeamMembers: 1,
    monthlyAiQuota: 30,
    recurring: true,
    features: [
      'Hasta 25 propiedades activas simultáneas',
      'Perfil profesional con verificación de matrícula y Trust Score',
      'CRM de leads y gestión de visitas',
      'Hasta 15 propuestas/mes en marketplace inverso',
      '30 usos/mes de asistente IA con detector de inconsistencias',
    ],
  },
  agency_pro: {
    id: 'agency_pro',
    name: 'Agency Pro',
    audience: 'Equipos comerciales e inmobiliarias en crecimiento',
    monthlyPriceArs: 89900,
    currency: 'ARS',
    maxActiveProperties: 120,
    maxMonthlyProposals: null,
    maxTeamMembers: 5,
    monthlyAiQuota: 150,
    recurring: true,
    features: [
      'Hasta 120 propiedades activas y hasta 5 usuarios de agencia',
      'Propuestas ilimitadas en marketplace inverso',
      'CRM con aislamiento de equipo y analítica comercial',
      '150 usos/mes de asistente IA (redacción, auditoría y CRM)',
      'Sin privilegios ocultos en ranking ni en Trust Score',
    ],
  },
  agency_enterprise: {
    id: 'agency_enterprise',
    name: 'Agency Enterprise',
    audience: 'Redes y grandes inmobiliarias',
    monthlyPriceArs: 199000,
    currency: 'ARS',
    maxActiveProperties: 1000,
    maxMonthlyProposals: null,
    maxTeamMembers: 25,
    monthlyAiQuota: 500,
    recurring: true,
    features: [
      'Hasta 1.000 propiedades activas y 25 usuarios por agencia',
      '500 usos/mes de asistente IA con control de cuota',
      'Exportación operativa y soporte prioritario de implementación',
      'Panel consolidado de equipo y auditoría',
      'Facturación y condiciones comerciales acordadas con el titular',
    ],
  },
}

export const SERVER_ADDONS: Record<AddonId, ServerAddonDefinition> = {
  pack_featured_boost: {
    id: 'pack_featured_boost',
    name: 'Visibilidad Destacada (30 días)',
    description:
      'Muestra un aviso con etiqueta visible "Destacado" en resultados durante 30 días. Nunca modifica Property Score ni Trust Score.',
    priceArs: 19900,
    currency: 'ARS',
    durationDays: 30,
  },
  pack_ai_credits: {
    id: 'pack_ai_credits',
    name: 'Pack +100 usos Asistente IA',
    description:
      'Suma 100 asistencias adicionales de redacción editable, control de inconsistencias y respuestas comerciales.',
    priceArs: 14900,
    currency: 'ARS',
    aiCreditsGranted: 100,
  },
}

export const FOUNDERS_MAX_SLOTS = 50
export const FOUNDERS_DURATION_DAYS = 90

export function isValidPaidPlanId(planId: unknown): planId is Exclude<BillingPlanId, 'owner_free'> {
  return planId === 'agency_basic' || planId === 'agency_pro' || planId === 'agency_enterprise'
}

export function isValidAddonId(addonId: unknown): addonId is AddonId {
  return addonId === 'pack_featured_boost' || addonId === 'pack_ai_credits'
}

export function estimateMercadoPagoFees(amountArs: number): {
  estimatedMpFeeArs: number
  estimatedNetArs: number
} {
  // Default Mercado Pago Argentina instant settlement rate (~6.29% + 21% IVA = 7.6109%)
  const baseRate = Number(process.env.MP_ESTIMATED_FEE_RATE || '0.0629')
  const ivaRate = Number(process.env.MP_FEE_IVA_RATE || '0.21')
  const fee = Math.round(amountArs * baseRate * (1 + ivaRate))
  return {
    estimatedMpFeeArs: fee,
    estimatedNetArs: Math.max(0, amountArs - fee),
  }
}
