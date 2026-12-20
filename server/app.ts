import express from 'express'
import cors from 'cors'
import { getAdminAuth, getAdminDb, requireAdmin, requireAuth, writeAuditLog, type AuthedRequest } from './firebaseAdmin.js'
import {
  buildInvoicesCsv,
  cancelUserSubscription,
  createAddonCheckoutPro,
  createSubscriptionCheckout,
  enrollFounder,
  getAdminRevenueReport,
  getPublicBillingOverview,
  getUserBillingDashboard,
  processMercadoPagoWebhook,
  reconcileSubscriptions,
  refundPaymentByAdmin,
  simulateSandboxPaymentEvent,
} from './billingService.js'
import {
  detectPropertyInconsistencies,
  generateCrmCommercialReply,
  generateEditablePropertyCopy,
} from './aiAssistant.js'
import { calculatePropertyScore } from '../src/services/scoring.js'
import type { BillingPlanId, ProfessionalProfile, PropertyRecord } from '../src/types/domain.js'

function calculateServerTrustScore(profile: ProfessionalProfile): number | null {
  const hasEnoughEvidence =
    profile.verificationStatus === 'verified' && (profile.verifiedTransactions >= 1 || profile.reviewCount >= 3)
  if (!hasEnoughEvidence) return null
  let score = 35
  if (profile.verificationStatus === 'verified') score += 20
  score += Math.min(profile.verifiedTransactions * 4, 20)
  if (profile.reviewCount >= 3 && profile.ratingAverage != null) {
    score += Math.round((Math.max(0, Math.min(5, profile.ratingAverage)) / 5) * 15)
  }
  if (profile.responseRate != null) {
    score += Math.round((Math.max(0, Math.min(100, profile.responseRate)) / 100) * 7)
  }
  if (profile.averageResponseMinutes != null && profile.averageResponseMinutes <= 120) score += 3
  return Math.min(100, score)
}

export function createServerApp() {
  const app = express()
  const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true)
        return cb(new Error('Origen CORS no autorizado.'))
      },
    }),
  )
  app.use(express.json({ limit: '512kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'proptrust-api', timestamp: new Date().toISOString() })
  })

  // --- Public Billing Catalog & Founders Remaining Slots ---
  app.get('/api/billing/plans', async (_req, res) => {
    try {
      res.json(await getPublicBillingOverview())
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error consultando planes.' })
    }
  })

  // --- Founders Enrollment (50 slots, 90 days, NO auto-debit) ---
  app.post('/api/billing/founders/enroll', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!
      const result = await enrollFounder({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        explicitNoAutoDebitConsent: Boolean(req.body?.explicitNoAutoDebitConsent),
      })
      res.status(201).json(result)
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo inscribir en Fundadores.' })
    }
  })

  // --- User Billing State ---
  app.get('/api/billing/me', requireAuth, async (req: AuthedRequest, res) => {
    try {
      res.json(await getUserBillingDashboard(req.authUser!.uid))
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error cargando tu facturación.' })
    }
  })

  // --- Mercado Pago Subscription Creation (server-validated price) ---
  app.post('/api/billing/subscriptions', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!
      const sub = await createSubscriptionCheckout({
        uid: user.uid,
        email: user.email,
        role: user.role,
        planId: req.body?.planId,
      })
      res.status(201).json(sub)
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo iniciar la suscripción.' })
    }
  })

  // --- Mercado Pago Checkout Pro (one-off platform services) ---
  app.post('/api/billing/checkout-pro', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!
      const order = await createAddonCheckoutPro({
        uid: user.uid,
        email: user.email,
        addonId: req.body?.addonId,
      })
      res.status(201).json(order)
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo iniciar Checkout Pro.' })
    }
  })

  // --- Mercado Pago Signed & Idempotent Webhook ---
  app.post('/api/billing/webhooks/mercadopago', async (req, res) => {
    try {
      const queryDataId =
        typeof req.query['data.id'] === 'string'
          ? req.query['data.id']
          : typeof req.query.id === 'string'
            ? req.query.id
            : undefined

      const result = await processMercadoPagoWebhook({
        xSignatureHeader: req.header('x-signature'),
        xRequestIdHeader: req.header('x-request-id'),
        queryDataId,
        body: (req.body || {}) as Record<string, unknown>,
      })
      res.status(result.statusCode).json(result.payload)
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error procesando webhook.' })
    }
  })

  // --- Sandbox Payment Simulator (disabled when MP_MODE === 'live') ---
  app.post('/api/billing/sandbox/simulate', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const subscriptionId = String(req.body?.subscriptionId || '')
      const outcome = req.body?.outcome
      if (!['approved', 'rejected', 'cancelled', 'refunded', 'duplicate', 'invalid_signature'].includes(outcome)) {
        res.status(400).json({ error: 'Resultado sandbox inválido.' })
        return
      }
      // Verify requester owns the subscription or is admin
      const subSnap = await getAdminDb().collection('subscriptions').doc(subscriptionId).get()
      if (!subSnap.exists) {
        res.status(404).json({ error: 'Suscripción no encontrada.' })
        return
      }
      const subOwner = subSnap.data()?.userId
      if (subOwner !== req.authUser!.uid && !['ADMIN', 'SUPER_ADMIN'].includes(req.authUser!.role)) {
        res.status(403).json({ error: 'No autorizado sobre esta suscripción.' })
        return
      }
      const result = await simulateSandboxPaymentEvent({ subscriptionId, outcome })
      res.status(result.statusCode).json(result.payload)
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error simulando evento sandbox.' })
    }
  })

  // --- Ley 24.240 Botón de Baja ---
  app.post('/api/billing/subscriptions/:id/cancel', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const result = await cancelUserSubscription({
        uid: req.authUser!.uid,
        subscriptionId: String(req.params.id),
        type: 'baja_suscripcion',
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      })
      res.json(result)
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo procesar la baja.' })
    }
  })

  // --- Ley 24.240 Botón de Arrepentimiento (10 días) ---
  app.post('/api/billing/arrepentimiento', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const subscriptionId = String(req.body?.subscriptionId || '')
      const result = await cancelUserSubscription({
        uid: req.authUser!.uid,
        subscriptionId,
        type: 'arrepentimiento_10_dias',
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      })
      res.json(result)
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo procesar el arrepentimiento.' })
    }
  })

  // --- Admin Billing & Revenue ---
  app.get('/api/billing/admin/revenue', requireAuth, requireAdmin, async (_req, res) => {
    try {
      res.json(await getAdminRevenueReport())
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error generando reporte de ingresos.' })
    }
  })

  app.get('/api/billing/admin/invoices.csv', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const csv = await buildInvoicesCsv()
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', 'attachment; filename="proptrust-facturacion-arca.csv"')
      res.send(csv)
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error exportando CSV.' })
    }
  })

  app.post('/api/billing/reconcile', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      res.json(await reconcileSubscriptions(req.authUser!.uid))
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error en conciliación.' })
    }
  })

  app.post('/api/billing/payments/:id/refund', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const result = await refundPaymentByAdmin({
        adminUid: req.authUser!.uid,
        paymentId: String(req.params.id),
        reason: typeof req.body?.reason === 'string' ? req.body.reason : undefined,
      })
      res.json(result)
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo reembolsar el pago.' })
    }
  })

  // --- Server-Side Authoritative Scoring & Transaction Verification ---
  app.post('/api/admin/transactions/:id/verify', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const status = req.body?.status
      if (status !== 'verified' && status !== 'rejected') {
        res.status(400).json({ error: 'Estado debe ser verified o rejected.' })
        return
      }
      const db = getAdminDb()
      const txRef = db.collection('transactions').doc(String(req.params.id))
      const txSnap = await txRef.get()
      if (!txSnap.exists) {
        res.status(404).json({ error: 'Operación no encontrada.' })
        return
      }
      const txData = txSnap.data() as { professionalId: string }
      const nowIso = new Date().toISOString()

      await txRef.set(
        {
          status,
          verifiedAt: status === 'verified' ? nowIso : null,
          verifiedBy: req.authUser!.uid,
          updatedAt: nowIso,
        },
        { merge: true },
      )

      // Recalculate authoritative Trust Score & verifiedTransactions count for the professional
      const profRef = db.collection('professionals').doc(txData.professionalId)
      const [profSnap, verifiedTxSnap, reviewsSnap] = await Promise.all([
        profRef.get(),
        db.collection('transactions').where('professionalId', '==', txData.professionalId).where('status', '==', 'verified').get(),
        db.collection('reviews').where('professionalId', '==', txData.professionalId).where('status', '==', 'published').get(),
      ])

      if (profSnap.exists) {
        const prof = { id: profSnap.id, ...profSnap.data() } as ProfessionalProfile
        const ratings = reviewsSnap.docs.map((d) => Number(d.data().rating || 0)).filter((r) => r >= 1 && r <= 5)
        const ratingAverage = ratings.length ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2)) : null
        const updatedProf: ProfessionalProfile = {
          ...prof,
          verifiedTransactions: verifiedTxSnap.size,
          reviewCount: ratings.length,
          ratingAverage,
        }
        const trustScore = calculateServerTrustScore(updatedProf)
        await profRef.set(
          {
            verifiedTransactions: verifiedTxSnap.size,
            reviewCount: ratings.length,
            ratingAverage,
            trustScore,
            updatedAt: nowIso,
          },
          { merge: true },
        )
      }

      await writeAuditLog({
        actorId: req.authUser!.uid,
        action: `admin.transaction_${status}`,
        targetType: 'transactions',
        targetId: String(req.params.id),
        metadata: { professionalId: txData.professionalId },
      })

      res.json({ ok: true, id: req.params.id, status })
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error verificando operación.' })
    }
  })

  app.post('/api/properties/:id/recalculate-score', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const db = getAdminDb()
      const propRef = db.collection('properties').doc(String(req.params.id))
      const propSnap = await propRef.get()
      if (!propSnap.exists) {
        res.status(404).json({ error: 'Propiedad no encontrada.' })
        return
      }
      const prop = { id: propSnap.id, ...propSnap.data() } as PropertyRecord
      const isOwnerOrAdmin = prop.ownerId === req.authUser!.uid || ['ADMIN', 'SUPER_ADMIN'].includes(req.authUser!.role)
      if (!isOwnerOrAdmin) {
        res.status(403).json({ error: 'No autorizado.' })
        return
      }

      const profSnap = await db.collection('professionals').doc(prop.ownerId).get()
      const ownerVerified = profSnap.exists && profSnap.data()?.verificationStatus === 'verified'
      const breakdown = calculatePropertyScore(prop, { ownerVerified })

      await propRef.set(
        {
          propertyScore: breakdown.total,
          propertyScoreVersion: breakdown.algorithmVersion,
          updatedAt: new Date().toISOString(),
        },
        { merge: true },
      )

      res.json({ propertyId: prop.id, breakdown })
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error calculando Property Score.' })
    }
  })

  // --- Controlled Super Admin Bootstrap (one-time, secret-gated for Martín) ---
  app.post('/api/admin/bootstrap-super-admin', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const configuredSecret = process.env.SUPER_ADMIN_BOOTSTRAP_SECRET
      const providedSecret = String(req.body?.bootstrapSecret || '')
      if (!configuredSecret || configuredSecret.length < 16 || providedSecret !== configuredSecret) {
        res.status(403).json({ error: 'Clave de bootstrap inválida o deshabilitada.' })
        return
      }

      const db = getAdminDb()
      const existingAdmins = await db.collection('users').where('role', '==', 'SUPER_ADMIN').limit(1).get()
      if (!existingAdmins.empty) {
        res.status(409).json({ error: 'Ya existe un SUPER_ADMIN configurado. El bootstrap inicial está cerrado.' })
        return
      }

      const uid = req.authUser!.uid
      await getAdminAuth().setCustomUserClaims(uid, { role: 'SUPER_ADMIN' })
      await db.collection('users').doc(uid).set(
        { role: 'SUPER_ADMIN', onboardingCompleted: true, updatedAt: new Date().toISOString() },
        { merge: true },
      )
      await writeAuditLog({
        actorId: uid,
        action: 'admin.bootstrap_super_admin',
        targetType: 'users',
        targetId: uid,
        metadata: { email: req.authUser!.email },
      })

      res.json({ ok: true, uid, role: 'SUPER_ADMIN', message: 'Super Admin habilitado. Volvé a iniciar sesión para refrescar el token.' })
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Error en bootstrap de Super Admin.' })
    }
  })

  // --- Controlled Gemini AI Endpoints (quota + guardrails) ---
  app.post('/api/ai/property-copy', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const userSnap = await getAdminDb().collection('users').doc(req.authUser!.uid).get()
      const plan = (userSnap.data()?.plan as BillingPlanId) || 'owner_free'
      const result = await generateEditablePropertyCopy(req.authUser!.uid, plan, req.body)
      res.json(result)
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo generar el borrador.' })
    }
  })

  app.post('/api/ai/check-inconsistencies', requireAuth, (req: AuthedRequest, res) => {
    const flags = detectPropertyInconsistencies({
      title: String(req.body?.title || ''),
      description: String(req.body?.description || ''),
      operation: req.body?.operation || 'sale',
      currency: req.body?.currency || 'USD',
      price: Number(req.body?.price || 0),
      areaM2: Number(req.body?.areaM2 || 0),
      rooms: Number(req.body?.rooms || 0),
      bedrooms: Number(req.body?.bedrooms || 0),
      bathrooms: Number(req.body?.bathrooms || 0),
      expenses: req.body?.expenses != null && req.body?.expenses !== '' ? Number(req.body.expenses) : undefined,
      neighborhood: String(req.body?.neighborhood || ''),
    })
    res.json({ flags })
  })

  app.post('/api/ai/crm-assist', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const userSnap = await getAdminDb().collection('users').doc(req.authUser!.uid).get()
      const plan = (userSnap.data()?.plan as BillingPlanId) || 'owner_free'
      const result = await generateCrmCommercialReply(req.authUser!.uid, plan, {
        propertyTitle: String(req.body?.propertyTitle || ''),
        requesterName: String(req.body?.requesterName || 'Interesado'),
        leadMessage: String(req.body?.leadMessage || ''),
        stage: String(req.body?.stage || 'new'),
      })
      res.json(result)
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'No se pudo generar sugerencia comercial.' })
    }
  })

  return app
}
