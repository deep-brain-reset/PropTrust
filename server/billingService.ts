import crypto from 'node:crypto'
import { getAdminDb, writeAuditLog } from './firebaseAdmin.js'
import {
  FOUNDERS_DURATION_DAYS,
  FOUNDERS_MAX_SLOTS,
  SERVER_ADDONS,
  SERVER_PLANS,
  estimateMercadoPagoFees,
  isValidAddonId,
  isValidPaidPlanId,
  type AddonId,
} from './billingCatalog.js'
import {
  MercadoPagoClient,
  computeMpWebhookSignature,
  getMpMode,
  getMpWebhookSecret,
  upsertMockPayment,
  upsertMockPreapproval,
  verifyMercadoPagoSignature,
} from './mercadopago.js'
import type {
  BillingPlanId,
  CancellationRequest,
  FounderEnrollment,
  InvoiceRecord,
  PaymentRecord,
  SubscriptionRecord,
  SubscriptionStatus,
} from '../src/types/domain.js'

const mpClient = new MercadoPagoClient()

function addDaysIso(start: Date, days: number): string {
  return new Date(start.getTime() + days * 24 * 60 * 60 * 1000).toISOString()
}

function getBeneficiaryLegalName(): string {
  return process.env.MP_BENEFICIARY_LEGAL_NAME || 'Martín (Titular PropTrust — configurar razón social/CUIT)'
}

function generateCode(prefix: string): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
}

export async function getPublicBillingOverview() {
  const db = getAdminDb()
  const foundersSnap = await db.collection('programState').doc('founders').get()
  const usedSlots = Number(foundersSnap.data()?.usedSlots || 0)

  return {
    provider: 'mercadopago',
    mode: mpClient.effectiveMode,
    currency: 'ARS',
    beneficiaryNote: 'Los cobros y facturación pertenecen exclusivamente a Martín (titular de PropTrust).',
    plans: Object.values(SERVER_PLANS),
    addons: Object.values(SERVER_ADDONS),
    founders: {
      maxSlots: FOUNDERS_MAX_SLOTS,
      usedSlots,
      remainingSlots: Math.max(0, FOUNDERS_MAX_SLOTS - usedSlots),
      durationDays: FOUNDERS_DURATION_DAYS,
      autoRenewEnabled: false,
    },
  }
}

/**
 * Atomic Founders Program enrollment:
 * - Strictly enforces 50-slot cap.
 * - Grants 90 days of platform access without commission.
 * - NEVER registers automatic billing or card charges (`autoRenewEnabled: false`).
 */
export async function enrollFounder(params: {
  uid: string
  email: string
  displayName: string
  role: string
  explicitNoAutoDebitConsent: boolean
}): Promise<FounderEnrollment> {
  if (!['AGENT', 'AGENCY', 'ADMIN', 'SUPER_ADMIN'].includes(params.role)) {
    throw new Error('El Programa Fundadores es exclusivo para corredores e inmobiliarias.')
  }
  if (!params.explicitNoAutoDebitConsent) {
    throw new Error('Debés confirmar que entendés las condiciones del Programa Fundadores (90 días sin débito automático).')
  }

  const db = getAdminDb()
  const stateRef = db.collection('programState').doc('founders')
  const enrollmentRef = db.collection('founderEnrollments').doc(params.uid)
  const userRef = db.collection('users').doc(params.uid)
  const profRef = db.collection('professionals').doc(params.uid)

  const enrollment = await db.runTransaction(async (tx) => {
    const [stateSnap, existingSnap, profSnap] = await Promise.all([
      tx.get(stateRef),
      tx.get(enrollmentRef),
      tx.get(profRef),
    ])

    if (existingSnap.exists) {
      return existingSnap.data() as FounderEnrollment
    }

    const usedSlots = Number(stateSnap.data()?.usedSlots || 0)
    if (usedSlots >= FOUNDERS_MAX_SLOTS) {
      throw new Error(`Se completaron los ${FOUNDERS_MAX_SLOTS} cupos del Programa Fundadores.`)
    }

    const now = new Date()
    const cohortNumber = usedSlots + 1
    const expiresAt = addDaysIso(now, FOUNDERS_DURATION_DAYS)

    const record: FounderEnrollment = {
      userId: params.uid,
      userEmail: params.email,
      displayName: params.displayName,
      cohortNumber,
      status: 'active',
      autoRenewEnabled: false,
      startedAt: now.toISOString(),
      expiresAt,
      consentNote:
        'Inscripción voluntaria sin tarjeta ni cobro automático. Al finalizar los 90 días requiere suscripción expresa.',
    }

    tx.set(stateRef, { usedSlots: cohortNumber, maxSlots: FOUNDERS_MAX_SLOTS, updatedAt: now.toISOString() }, { merge: true })
    tx.set(enrollmentRef, record)
    tx.set(
      userRef,
      {
        founderStatus: 'active',
        founderCohortNumber: cohortNumber,
        founderExpiresAt: expiresAt,
        subscriptionStatus: 'founder_active',
        plan: 'agency_basic',
        updatedAt: now.toISOString(),
      },
      { merge: true },
    )
    if (profSnap.exists) {
      tx.set(profRef, { founderEligible: true, updatedAt: now.toISOString() }, { merge: true })
    }

    return record
  })

  await writeAuditLog({
    actorId: params.uid,
    action: 'billing.founder_enrolled',
    targetType: 'founderEnrollments',
    targetId: params.uid,
    metadata: { cohortNumber: enrollment.cohortNumber, expiresAt: enrollment.expiresAt, autoRenewEnabled: false },
  })

  return enrollment
}

/**
 * Creates a Mercado Pago Subscription (Preapproval) using SERVER-VALIDATED ARS pricing.
 * NEVER activates the plan on creation or redirect — waits for verified webhook.
 */
export async function createSubscriptionCheckout(params: {
  uid: string
  email: string
  role: string
  planId: unknown
}): Promise<SubscriptionRecord> {
  if (!isValidPaidPlanId(params.planId)) {
    throw new Error('Plan inválido. Elegí agency_basic, agency_pro o agency_enterprise.')
  }
  if (!['AGENT', 'AGENCY', 'ADMIN', 'SUPER_ADMIN'].includes(params.role)) {
    throw new Error('Las suscripciones pagas están reservadas a cuentas de corredores o inmobiliarias. Los dueños particulares publican gratis.')
  }

  const plan = SERVER_PLANS[params.planId]
  const db = getAdminDb()
  const now = new Date().toISOString()
  const subId = `sub_${crypto.randomBytes(6).toString('hex')}`
  const externalReference = `proptrust:sub:${subId}:${params.uid}`
  const publicAppUrl = (process.env.PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/$/, '')

  const mpRes = await mpClient.createPreapproval({
    reason: `PropTrust SaaS — ${plan.name} (Mensual)`,
    externalReference,
    payerEmail: params.email,
    amountArs: plan.monthlyPriceArs,
    backUrl: `${publicAppUrl}/mi-plan?returned=1&sub=${subId}`,
  })

  const record: SubscriptionRecord = {
    id: subId,
    userId: params.uid,
    userEmail: params.email,
    planId: plan.id,
    provider: 'mercadopago',
    providerMode: mpClient.effectiveMode,
    mpPreapprovalId: mpRes.id,
    status: 'pending',
    amountArs: plan.monthlyPriceArs,
    currency: 'ARS',
    initPoint: mpRes.init_point,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    cancellationCode: null,
    cancelledAt: null,
    lastPaymentId: null,
    lastWebhookEventId: null,
    createdAt: now,
    updatedAt: now,
  }

  await db.collection('subscriptions').doc(subId).set(record)
  await writeAuditLog({
    actorId: params.uid,
    action: 'billing.subscription_initiated',
    targetType: 'subscriptions',
    targetId: subId,
    metadata: { planId: plan.id, amountArs: plan.monthlyPriceArs, mpPreapprovalId: mpRes.id },
  })

  return record
}

/**
 * Creates a Checkout Pro preference for one-off platform services (never real estate brokerage funds).
 */
export async function createAddonCheckoutPro(params: {
  uid: string
  email: string
  addonId: unknown
}) {
  if (!isValidAddonId(params.addonId)) {
    throw new Error('Servicio puntual inválido.')
  }
  const addon = SERVER_ADDONS[params.addonId]
  const db = getAdminDb()
  const now = new Date().toISOString()
  const orderId = `ord_${crypto.randomBytes(6).toString('hex')}`
  const externalReference = `proptrust:order:${orderId}:${params.uid}`
  const publicAppUrl = (process.env.PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/$/, '')
  const backendUrl = (process.env.BACKEND_PUBLIC_URL || 'http://localhost:8787').replace(/\/$/, '')

  const pref = await mpClient.createCheckoutProPreference({
    title: `PropTrust — ${addon.name}`,
    description: addon.description,
    externalReference,
    payerEmail: params.email,
    amountArs: addon.priceArs,
    backUrls: {
      success: `${publicAppUrl}/mi-plan?addon_return=success&order=${orderId}`,
      pending: `${publicAppUrl}/mi-plan?addon_return=pending&order=${orderId}`,
      failure: `${publicAppUrl}/mi-plan?addon_return=failure&order=${orderId}`,
    },
    notificationUrl: `${backendUrl}/api/billing/webhooks/mercadopago`,
  })

  const orderDoc = {
    id: orderId,
    userId: params.uid,
    userEmail: params.email,
    addonId: addon.id,
    amountArs: addon.priceArs,
    currency: 'ARS',
    mpPreferenceId: pref.id,
    initPoint: mpClient.effectiveMode === 'sandbox' ? pref.sandbox_init_point || pref.init_point : pref.init_point,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  }

  await db.collection('addonOrders').doc(orderId).set(orderDoc)
  await writeAuditLog({
    actorId: params.uid,
    action: 'billing.checkout_pro_initiated',
    targetType: 'addonOrders',
    targetId: orderId,
    metadata: { addonId: addon.id, amountArs: addon.priceArs },
  })

  return orderDoc
}

function parseExternalReference(ref: string | undefined): {
  kind: 'sub' | 'order' | 'unknown'
  entityId?: string
  userId?: string
} {
  if (!ref) return { kind: 'unknown' }
  const parts = ref.split(':')
  if (parts[0] === 'proptrust' && (parts[1] === 'sub' || parts[1] === 'order') && parts[2] && parts[3]) {
    return { kind: parts[1], entityId: parts[2], userId: parts[3] }
  }
  return { kind: 'unknown' }
}

/**
 * Signed + Idempotent Mercado Pago Webhook Processor.
 * 1. Verifies HMAC-SHA256 `x-signature` header.
 * 2. Deduplicates atomically in `billingWebhookEvents/{eventKey}`.
 * 3. Fetches authoritative status from Mercado Pago API (never trusts raw body).
 * 4. Updates subscriptions, user entitlements, payment ledger, invoices, and audit logs.
 */
export async function processMercadoPagoWebhook(params: {
  xSignatureHeader: string | undefined
  xRequestIdHeader: string | undefined
  queryDataId: string | undefined
  body: Record<string, unknown>
}): Promise<{
  statusCode: number
  payload: Record<string, unknown>
}> {
  const bodyData = (params.body.data || {}) as Record<string, unknown>
  const dataId = String(params.queryDataId || bodyData.id || params.body.id || '').trim()
  const topic = String(params.body.type || params.body.topic || '').trim()
  const action = String(params.body.action || 'updated').trim()

  const sigCheck = verifyMercadoPagoSignature({
    xSignatureHeader: params.xSignatureHeader,
    xRequestIdHeader: params.xRequestIdHeader,
    dataId,
    secret: getMpWebhookSecret(),
  })

  if (!sigCheck.valid) {
    await writeAuditLog({
      actorId: 'webhook:mercadopago',
      action: 'billing.webhook_signature_rejected',
      targetType: 'billingWebhookEvents',
      targetId: dataId || 'unknown',
      metadata: { reason: sigCheck.reason, topic, requestId: params.xRequestIdHeader || null },
    })
    return {
      statusCode: 401,
      payload: { error: 'Firma de webhook inválida.', reason: sigCheck.reason },
    }
  }

  if (!dataId) {
    return { statusCode: 400, payload: { error: 'data.id faltante en notificación.' } }
  }

  const db = getAdminDb()
  const eventKey = `${topic || 'unknown'}_${dataId}_${action}_${params.xRequestIdHeader || sigCheck.ts || 'no-req'}`
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 180)
  const eventRef = db.collection('billingWebhookEvents').doc(eventKey)

  const alreadyProcessed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(eventRef)
    if (snap.exists) return true
    tx.set(eventRef, {
      eventKey,
      topic,
      action,
      dataId,
      requestId: params.xRequestIdHeader || null,
      receivedAt: new Date().toISOString(),
      status: 'processing',
    })
    return false
  })

  if (alreadyProcessed) {
    return { statusCode: 200, payload: { received: true, duplicate: true, eventKey } }
  }

  const now = new Date()
  const nowIso = now.toISOString()

  try {
    if (topic === 'subscription_preapproval' || topic === 'preapproval') {
      const mpSub = await mpClient.getPreapproval(dataId)
      if (!mpSub) {
        await eventRef.set({ status: 'ignored_not_found', processedAt: nowIso }, { merge: true })
        return { statusCode: 200, payload: { received: true, ignored: 'preapproval_not_found' } }
      }

      const parsedRef = parseExternalReference(mpSub.external_reference)
      let subDocRef = parsedRef.kind === 'sub' && parsedRef.entityId
        ? db.collection('subscriptions').doc(parsedRef.entityId)
        : null

      if (!subDocRef) {
        const byMp = await db.collection('subscriptions').where('mpPreapprovalId', '==', mpSub.id).limit(1).get()
        if (!byMp.empty) subDocRef = byMp.docs[0].ref
      }

      if (!subDocRef) {
        await eventRef.set({ status: 'ignored_unmatched_sub', processedAt: nowIso }, { merge: true })
        return { statusCode: 200, payload: { received: true, ignored: 'subscription_unmatched' } }
      }

      const subSnap = await subDocRef.get()
      if (!subSnap.exists) {
        await eventRef.set({ status: 'ignored_missing_sub', processedAt: nowIso }, { merge: true })
        return { statusCode: 200, payload: { received: true, ignored: 'subscription_missing' } }
      }

      const sub = subSnap.data() as SubscriptionRecord
      const mappedStatus: SubscriptionStatus =
        mpSub.status === 'authorized'
          ? 'authorized'
          : mpSub.status === 'paused'
            ? 'paused'
            : mpSub.status === 'cancelled'
              ? 'cancelled'
              : 'pending'

      const updates: Partial<SubscriptionRecord> = {
        status: mappedStatus,
        lastWebhookEventId: eventKey,
        updatedAt: nowIso,
      }
      if (mappedStatus === 'authorized') {
        updates.currentPeriodStart = nowIso
        updates.currentPeriodEnd = addDaysIso(now, 30)
      }
      if (mappedStatus === 'cancelled') {
        updates.cancelledAt = nowIso
      }

      await subDocRef.set(updates, { merge: true })

      const userPlanUpdate: Record<string, unknown> = {
        subscriptionId: sub.id,
        subscriptionStatus: mappedStatus,
        updatedAt: nowIso,
      }
      if (mappedStatus === 'authorized') {
        userPlanUpdate.plan = sub.planId
      } else if (mappedStatus === 'cancelled') {
        userPlanUpdate.plan = 'owner_free'
      }
      await db.collection('users').doc(sub.userId).set(userPlanUpdate, { merge: true })

      await writeAuditLog({
        actorId: 'webhook:mercadopago',
        action: `billing.subscription_${mappedStatus}`,
        targetType: 'subscriptions',
        targetId: sub.id,
        metadata: { mpPreapprovalId: mpSub.id, planId: sub.planId, eventKey },
      })

      await eventRef.set({ status: 'processed', mappedStatus, processedAt: nowIso }, { merge: true })
      return { statusCode: 200, payload: { received: true, subscriptionId: sub.id, status: mappedStatus } }
    }

    if (topic === 'payment' || topic === 'subscription_authorized_payment') {
      const mpPay = await mpClient.getPayment(dataId)
      if (!mpPay) {
        await eventRef.set({ status: 'ignored_payment_not_found', processedAt: nowIso }, { merge: true })
        return { statusCode: 200, payload: { received: true, ignored: 'payment_not_found' } }
      }

      const parsedRef = parseExternalReference(mpPay.external_reference)
      let userId = parsedRef.userId || ''
      let planId: BillingPlanId | null = null
      let addonId: AddonId | null = null
      let subscriptionId: string | null = null
      let orderId: string | null = null
      let expectedAmountArs = mpPay.transaction_amount

      if (parsedRef.kind === 'sub' && parsedRef.entityId) {
        const subSnap = await db.collection('subscriptions').doc(parsedRef.entityId).get()
        if (subSnap.exists) {
          const sub = subSnap.data() as SubscriptionRecord
          subscriptionId = sub.id
          userId = sub.userId
          planId = sub.planId
          expectedAmountArs = sub.amountArs
        }
      } else if (parsedRef.kind === 'order' && parsedRef.entityId) {
        const ordSnap = await db.collection('addonOrders').doc(parsedRef.entityId).get()
        if (ordSnap.exists) {
          const ord = ordSnap.data() as { id: string; userId: string; addonId: AddonId; amountArs: number }
          orderId = ord.id
          userId = ord.userId
          addonId = ord.addonId
          expectedAmountArs = ord.amountArs
        }
      }

      // Server-side price integrity validation: never grant plan if paid amount < authoritative price
      const amountValid = mpPay.currency_id === 'ARS' && mpPay.transaction_amount >= expectedAmountArs
      const fees = estimateMercadoPagoFees(mpPay.transaction_amount)
      const paymentDocId = `pay_${mpPay.id.replace(/[^a-zA-Z0-9._-]/g, '_')}`

      const paymentRecord: PaymentRecord = {
        id: paymentDocId,
        userId: userId || 'unknown',
        subscriptionId,
        orderId,
        planId,
        addonId,
        provider: 'mercadopago',
        mpPaymentId: mpPay.id,
        status: mpPay.status,
        amountArs: mpPay.transaction_amount,
        estimatedMpFeeArs: fees.estimatedMpFeeArs,
        estimatedNetArs: fees.estimatedNetArs,
        currency: 'ARS',
        payerEmail: mpPay.payer?.email,
        statusDetail: mpPay.status_detail,
        refundedAmountArs: mpPay.status === 'refunded' ? mpPay.transaction_amount : 0,
        refundedAt: mpPay.status === 'refunded' ? nowIso : null,
        createdAt: nowIso,
        updatedAt: nowIso,
      }

      await db.collection('payments').doc(paymentDocId).set(paymentRecord, { merge: true })

      if (mpPay.status === 'approved' && amountValid && userId) {
        // Grant entitlement & issue internal invoice ledger record for Martín's ARCA Factura C/B
        if (subscriptionId && planId) {
          await db.collection('subscriptions').doc(subscriptionId).set(
            {
              status: 'authorized',
              currentPeriodStart: nowIso,
              currentPeriodEnd: addDaysIso(now, 30),
              lastPaymentId: paymentDocId,
              lastWebhookEventId: eventKey,
              updatedAt: nowIso,
            },
            { merge: true },
          )
          await db.collection('users').doc(userId).set(
            {
              plan: planId,
              subscriptionId,
              subscriptionStatus: 'authorized',
              updatedAt: nowIso,
            },
            { merge: true },
          )
        } else if (orderId && addonId) {
          await db.collection('addonOrders').doc(orderId).set({ status: 'paid', paymentId: paymentDocId, updatedAt: nowIso }, { merge: true })
          const addonDef = SERVER_ADDONS[addonId]
          if (addonDef.aiCreditsGranted) {
            const userRef = db.collection('users').doc(userId)
            await db.runTransaction(async (tx) => {
              const uSnap = await tx.get(userRef)
              const prev = Number(uSnap.data()?.aiExtraCredits || 0)
              tx.set(userRef, { aiExtraCredits: prev + addonDef.aiCreditsGranted!, updatedAt: nowIso }, { merge: true })
            })
          }
        }

        const invoiceId = `inv_${paymentDocId}`
        const invoiceRef = db.collection('invoices').doc(invoiceId)
        const existingInv = await invoiceRef.get()
        if (!existingInv.exists) {
          const invoice: InvoiceRecord = {
            id: invoiceId,
            invoiceNumber: generateCode('PT-ARS'),
            userId,
            paymentId: paymentDocId,
            subscriptionId,
            description: planId
              ? `Suscripción mensual PropTrust — ${SERVER_PLANS[planId].name}`
              : addonId
                ? `Servicio plataforma PropTrust — ${SERVER_ADDONS[addonId].name}`
                : 'Servicio de software PropTrust',
            amountArs: mpPay.transaction_amount,
            currency: 'ARS',
            fiscalStatus: 'pending_arca_emission',
            arcaVoucherNumber: null,
            issuedAt: nowIso,
            beneficiaryLegalName: getBeneficiaryLegalName(),
          }
          await invoiceRef.set(invoice)
        }
      } else if ((mpPay.status === 'rejected' || mpPay.status === 'cancelled') && subscriptionId && userId) {
        // Failed payment -> mark past_due / never grant paid plan
        await db.collection('subscriptions').doc(subscriptionId).set(
          { status: 'past_due', lastPaymentId: paymentDocId, lastWebhookEventId: eventKey, updatedAt: nowIso },
          { merge: true },
        )
        await db.collection('users').doc(userId).set(
          { subscriptionStatus: 'past_due', updatedAt: nowIso },
          { merge: true },
        )
      } else if ((mpPay.status === 'refunded' || mpPay.status === 'charged_back') && userId) {
        if (subscriptionId) {
          await db.collection('subscriptions').doc(subscriptionId).set(
            { status: 'refunded', lastPaymentId: paymentDocId, updatedAt: nowIso },
            { merge: true },
          )
          await db.collection('users').doc(userId).set(
            { plan: 'owner_free', subscriptionStatus: 'refunded', updatedAt: nowIso },
            { merge: true },
          )
        }
        await db.collection('invoices').doc(`inv_${paymentDocId}`).set(
          { fiscalStatus: 'credit_note_needed' },
          { merge: true },
        )
      }

      await writeAuditLog({
        actorId: 'webhook:mercadopago',
        action: `billing.payment_${mpPay.status}`,
        targetType: 'payments',
        targetId: paymentDocId,
        metadata: { userId, subscriptionId, orderId, amountArs: mpPay.transaction_amount, amountValid, eventKey },
      })

      await eventRef.set({ status: 'processed', paymentStatus: mpPay.status, processedAt: nowIso }, { merge: true })
      return { statusCode: 200, payload: { received: true, paymentId: paymentDocId, status: mpPay.status } }
    }

    await eventRef.set({ status: 'ignored_topic', processedAt: nowIso }, { merge: true })
    return { statusCode: 200, payload: { received: true, ignored: topic } }
  } catch (err) {
    await eventRef.set(
      { status: 'failed', error: err instanceof Error ? err.message : 'unknown_error', failedAt: nowIso },
      { merge: true },
    )
    throw err
  }
}

/**
 * Sandbox-only simulator (STRICTLY disabled when MP_MODE === 'live').
 * Executes the REAL signed webhook pipeline so approved, rejected, cancelled,
 * refunded, duplicate, and invalid-signature paths are tested end-to-end without real charges.
 */
export async function simulateSandboxPaymentEvent(params: {
  subscriptionId: string
  outcome: 'approved' | 'rejected' | 'cancelled' | 'refunded' | 'duplicate' | 'invalid_signature'
}) {
  if (getMpMode() === 'live') {
    throw new Error('La simulación sandbox está deshabilitada en modo producción.')
  }

  const db = getAdminDb()
  const subSnap = await db.collection('subscriptions').doc(params.subscriptionId).get()
  if (!subSnap.exists) {
    throw new Error('Suscripción no encontrada.')
  }
  const sub = subSnap.data() as SubscriptionRecord
  const ts = String(Math.floor(Date.now() / 1000))
  const requestId = `sandbox-req-${crypto.randomBytes(4).toString('hex')}`

  if (params.outcome === 'cancelled') {
    upsertMockPreapproval({
      id: sub.mpPreapprovalId,
      status: 'cancelled',
      init_point: sub.initPoint || '',
      external_reference: `proptrust:sub:${sub.id}:${sub.userId}`,
    })
    const sig = computeMpWebhookSignature({
      dataId: sub.mpPreapprovalId,
      requestId,
      ts,
      secret: getMpWebhookSecret(),
    })
    return processMercadoPagoWebhook({
      xSignatureHeader: `ts=${ts},v1=${sig}`,
      xRequestIdHeader: requestId,
      queryDataId: sub.mpPreapprovalId,
      body: { type: 'subscription_preapproval', action: 'updated', data: { id: sub.mpPreapprovalId } },
    })
  }

  const mpPaymentId =
    params.outcome === 'duplicate' && sub.lastPaymentId
      ? sub.lastPaymentId.replace(/^pay_/, '')
      : `mp_pay_sandbox_${crypto.randomBytes(5).toString('hex')}`

  const mpStatus =
    params.outcome === 'approved' || params.outcome === 'duplicate' || params.outcome === 'invalid_signature'
      ? 'approved'
      : params.outcome

  upsertMockPayment({
    id: mpPaymentId,
    status: mpStatus,
    status_detail: mpStatus === 'approved' ? 'accredited' : mpStatus === 'rejected' ? 'cc_rejected_insufficient_amount' : mpStatus,
    transaction_amount: sub.amountArs,
    currency_id: 'ARS',
    external_reference: `proptrust:sub:${sub.id}:${sub.userId}`,
    payer: { email: sub.userEmail },
    preapproval_id: sub.mpPreapprovalId,
  })

  if (params.outcome === 'invalid_signature') {
    return processMercadoPagoWebhook({
      xSignatureHeader: `ts=${ts},v1=${'0'.repeat(64)}`,
      xRequestIdHeader: requestId,
      queryDataId: mpPaymentId,
      body: { type: 'payment', action: 'payment.created', data: { id: mpPaymentId } },
    })
  }

  const fixedReqId = params.outcome === 'duplicate' ? `dup-req-${mpPaymentId}` : requestId
  const sig = computeMpWebhookSignature({
    dataId: mpPaymentId,
    requestId: fixedReqId,
    ts,
    secret: getMpWebhookSecret(),
  })

  const first = await processMercadoPagoWebhook({
    xSignatureHeader: `ts=${ts},v1=${sig}`,
    xRequestIdHeader: fixedReqId,
    queryDataId: mpPaymentId,
    body: { type: 'payment', action: 'payment.created', data: { id: mpPaymentId } },
  })

  if (params.outcome === 'duplicate') {
    const second = await processMercadoPagoWebhook({
      xSignatureHeader: `ts=${ts},v1=${sig}`,
      xRequestIdHeader: fixedReqId,
      queryDataId: mpPaymentId,
      body: { type: 'payment', action: 'payment.created', data: { id: mpPaymentId } },
    })
    return {
      statusCode: second.statusCode,
      payload: { first: first.payload, second: second.payload, idempotent: Boolean(second.payload.duplicate) },
    }
  }

  return first
}

/**
 * Ley 24.240 Botón de Baja / Botón de Arrepentimiento (10 días).
 */
export async function cancelUserSubscription(params: {
  uid: string
  subscriptionId: string
  type: 'baja_suscripcion' | 'arrepentimiento_10_dias'
  reason?: string
}): Promise<CancellationRequest> {
  const db = getAdminDb()
  const subRef = db.collection('subscriptions').doc(params.subscriptionId)
  const subSnap = await subRef.get()
  if (!subSnap.exists) throw new Error('Suscripción no encontrada.')
  const sub = subSnap.data() as SubscriptionRecord
  if (sub.userId !== params.uid) throw new Error('No tenés permiso sobre esta suscripción.')

  await mpClient.cancelPreapproval(sub.mpPreapprovalId)

  const nowIso = new Date().toISOString()
  const code = generateCode(params.type === 'arrepentimiento_10_dias' ? 'ARREP' : 'BAJA')

  await subRef.set(
    {
      status: 'cancelled',
      cancellationCode: code,
      cancelledAt: nowIso,
      updatedAt: nowIso,
    },
    { merge: true },
  )
  await db.collection('users').doc(params.uid).set(
    {
      plan: 'owner_free',
      subscriptionStatus: 'cancelled',
      updatedAt: nowIso,
    },
    { merge: true },
  )

  const reqDoc: CancellationRequest = {
    id: `cancel_${crypto.randomBytes(5).toString('hex')}`,
    userId: params.uid,
    subscriptionId: sub.id,
    type: params.type,
    code,
    reason: (params.reason || '').slice(0, 500),
    status: params.type === 'arrepentimiento_10_dias' ? 'pending_refund_review' : 'processed',
    createdAt: nowIso,
  }

  await db.collection('cancellationRequests').doc(reqDoc.id).set(reqDoc)
  await writeAuditLog({
    actorId: params.uid,
    action: `billing.${params.type}`,
    targetType: 'subscriptions',
    targetId: sub.id,
    metadata: { code, reason: reqDoc.reason },
  })

  return reqDoc
}

export async function refundPaymentByAdmin(params: {
  adminUid: string
  paymentId: string
  reason?: string
}) {
  const db = getAdminDb()
  const payRef = db.collection('payments').doc(params.paymentId)
  const paySnap = await payRef.get()
  if (!paySnap.exists) throw new Error('Pago no encontrado.')
  const pay = paySnap.data() as PaymentRecord
  if (pay.status !== 'approved') {
    throw new Error(`Solo se pueden reembolsar pagos aprobados (estado actual: ${pay.status}).`)
  }

  const mpRefund = await mpClient.refundPayment(pay.mpPaymentId)
  const nowIso = new Date().toISOString()

  await payRef.set(
    {
      status: 'refunded',
      refundedAmountArs: pay.amountArs,
      refundedAt: nowIso,
      updatedAt: nowIso,
    },
    { merge: true },
  )
  await db.collection('invoices').doc(`inv_${pay.id}`).set(
    { fiscalStatus: 'credit_note_needed' },
    { merge: true },
  )
  if (pay.subscriptionId) {
    await db.collection('subscriptions').doc(pay.subscriptionId).set(
      { status: 'refunded', updatedAt: nowIso },
      { merge: true },
    )
    await db.collection('users').doc(pay.userId).set(
      { plan: 'owner_free', subscriptionStatus: 'refunded', updatedAt: nowIso },
      { merge: true },
    )
  }

  await writeAuditLog({
    actorId: params.adminUid,
    action: 'billing.admin_refund',
    targetType: 'payments',
    targetId: pay.id,
    metadata: { mpRefundId: mpRefund.id, amountArs: pay.amountArs, reason: params.reason || '' },
  })

  return { paymentId: pay.id, mpRefundId: mpRefund.id, refundedAmountArs: pay.amountArs }
}

export async function reconcileSubscriptions(adminUid: string) {
  const db = getAdminDb()
  const snap = await db.collection('subscriptions').limit(100).get()
  const now = new Date()
  const nowIso = now.toISOString()
  let checked = 0
  let updated = 0

  for (const docSnap of snap.docs) {
    checked++
    const sub = docSnap.data() as SubscriptionRecord
    const remote = await mpClient.getPreapproval(sub.mpPreapprovalId)
    if (!remote) continue
    if (remote.status !== sub.status && (remote.status === 'authorized' || remote.status === 'cancelled' || remote.status === 'paused')) {
      updated++
      await docSnap.ref.set({ status: remote.status, updatedAt: nowIso }, { merge: true })
      await db.collection('users').doc(sub.userId).set(
        {
          subscriptionStatus: remote.status,
          plan: remote.status === 'authorized' ? sub.planId : remote.status === 'cancelled' ? 'owner_free' : sub.planId,
          updatedAt: nowIso,
        },
        { merge: true },
      )
    }
  }

  // Also expire any Founder enrollments past 90 days WITHOUT auto-charging!
  const foundersSnap = await db.collection('founderEnrollments').where('status', '==', 'active').limit(100).get()
  let foundersExpired = 0
  for (const fDoc of foundersSnap.docs) {
    const f = fDoc.data() as FounderEnrollment
    if (new Date(f.expiresAt).getTime() <= now.getTime()) {
      foundersExpired++
      await fDoc.ref.set({ status: 'expired' }, { merge: true })
      await db.collection('users').doc(f.userId).set(
        { founderStatus: 'expired', subscriptionStatus: 'founder_expired', plan: 'owner_free', updatedAt: nowIso },
        { merge: true },
      )
    }
  }

  await writeAuditLog({
    actorId: adminUid,
    action: 'billing.reconcile',
    targetType: 'subscriptions',
    targetId: 'batch',
    metadata: { checked, updated, foundersExpired },
  })

  return { checked, updated, foundersExpired, reconciledAt: nowIso }
}

export async function getUserBillingDashboard(uid: string) {
  const db = getAdminDb()
  const [userSnap, founderSnap, subsSnap, paysSnap, invSnap, cancelSnap] = await Promise.all([
    db.collection('users').doc(uid).get(),
    db.collection('founderEnrollments').doc(uid).get(),
    db.collection('subscriptions').where('userId', '==', uid).limit(20).get(),
    db.collection('payments').where('userId', '==', uid).limit(30).get(),
    db.collection('invoices').where('userId', '==', uid).limit(30).get(),
    db.collection('cancellationRequests').where('userId', '==', uid).limit(20).get(),
  ])

  return {
    plan: (userSnap.data()?.plan as BillingPlanId) || 'owner_free',
    subscriptionStatus: (userSnap.data()?.subscriptionStatus as SubscriptionStatus) || 'none',
    founder: founderSnap.exists ? (founderSnap.data() as FounderEnrollment) : null,
    subscriptions: subsSnap.docs.map((d) => d.data() as SubscriptionRecord),
    payments: paysSnap.docs.map((d) => d.data() as PaymentRecord),
    invoices: invSnap.docs.map((d) => d.data() as InvoiceRecord),
    cancellations: cancelSnap.docs.map((d) => d.data() as CancellationRequest),
    providerMode: mpClient.effectiveMode,
  }
}

export async function getAdminRevenueReport() {
  const db = getAdminDb()
  const [subsSnap, paysSnap, invSnap, foundersSnap, stateSnap] = await Promise.all([
    db.collection('subscriptions').limit(200).get(),
    db.collection('payments').limit(200).get(),
    db.collection('invoices').limit(200).get(),
    db.collection('founderEnrollments').limit(100).get(),
    db.collection('programState').doc('founders').get(),
  ])

  const subscriptions = subsSnap.docs.map((d) => d.data() as SubscriptionRecord)
  const payments = paysSnap.docs.map((d) => d.data() as PaymentRecord)
  const invoices = invSnap.docs.map((d) => d.data() as InvoiceRecord)
  const founders = foundersSnap.docs.map((d) => d.data() as FounderEnrollment)

  const activeSubs = subscriptions.filter((s) => s.status === 'authorized')
  const mrrArs = activeSubs.reduce((sum, s) => sum + s.amountArs, 0)
  const approvedPayments = payments.filter((p) => p.status === 'approved')
  const refundedPayments = payments.filter((p) => p.status === 'refunded' || p.status === 'charged_back')
  const failedPayments = payments.filter((p) => p.status === 'rejected' || p.status === 'cancelled')

  const grossCollectedArs = approvedPayments.reduce((sum, p) => sum + p.amountArs, 0)
  const totalRefundedArs = refundedPayments.reduce((sum, p) => sum + (p.refundedAmountArs || p.amountArs), 0)
  const estimatedMpFeesArs = approvedPayments.reduce((sum, p) => sum + p.estimatedMpFeeArs, 0)
  const estimatedNetBeforeTaxesArs = Math.max(0, grossCollectedArs - totalRefundedArs - estimatedMpFeesArs)

  return {
    providerMode: mpClient.effectiveMode,
    beneficiaryLegalName: getBeneficiaryLegalName(),
    mrrArs,
    activeSubscriptionsCount: activeSubs.length,
    subscriptionsByPlan: {
      agency_basic: activeSubs.filter((s) => s.planId === 'agency_basic').length,
      agency_pro: activeSubs.filter((s) => s.planId === 'agency_pro').length,
      agency_enterprise: activeSubs.filter((s) => s.planId === 'agency_enterprise').length,
    },
    grossCollectedArs,
    totalRefundedArs,
    estimatedMpFeesArs,
    estimatedNetBeforeTaxesArs,
    approvedPaymentsCount: approvedPayments.length,
    failedPaymentsCount: failedPayments.length,
    refundedPaymentsCount: refundedPayments.length,
    pendingArcaInvoicesCount: invoices.filter((i) => i.fiscalStatus === 'pending_arca_emission').length,
    founders: {
      usedSlots: Number(stateSnap.data()?.usedSlots || founders.length),
      maxSlots: FOUNDERS_MAX_SLOTS,
      activeCount: founders.filter((f) => f.status === 'active').length,
    },
    subscriptions,
    payments,
    invoices,
  }
}

export async function buildInvoicesCsv(): Promise<string> {
  const db = getAdminDb()
  const snap = await db.collection('invoices').limit(500).get()
  const header = 'invoiceNumber,issuedAt,userId,paymentId,description,amountArs,currency,fiscalStatus,arcaVoucherNumber,beneficiary'
  const rows = snap.docs.map((d) => {
    const inv = d.data() as InvoiceRecord
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    return [
      esc(inv.invoiceNumber),
      esc(inv.issuedAt),
      esc(inv.userId),
      esc(inv.paymentId),
      esc(inv.description),
      inv.amountArs,
      esc(inv.currency),
      esc(inv.fiscalStatus),
      esc(inv.arcaVoucherNumber || ''),
      esc(inv.beneficiaryLegalName),
    ].join(',')
  })
  return [header, ...rows].join('\n')
}
