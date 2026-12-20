import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'

process.env.FIREBASE_PROJECT_ID = 'demo-proptrust'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
process.env.MP_MODE = 'mock'
process.env.MP_WEBHOOK_SECRET = 'integration-test-webhook-secret'
process.env.SUPER_ADMIN_BOOTSTRAP_SECRET = 'bootstrap-secret-for-martin-123456'

import { createServerApp } from '../../server/app.js'
import { getAdminAuth, getAdminDb } from '../../server/firebaseAdmin.js'
import {
  computeMpWebhookSignature,
  resetMockMercadoPagoStore,
  upsertMockPayment,
} from '../../server/mercadopago.js'

const app = createServerApp()

async function createEmulatedUserAndToken(params: {
  email: string
  password: string
  displayName: string
  role: 'BUYER' | 'OWNER' | 'AGENT' | 'AGENCY' | 'SUPER_ADMIN'
}) {
  const auth = getAdminAuth()
  let uid: string
  try {
    const existing = await auth.getUserByEmail(params.email)
    uid = existing.uid
  } catch {
    const created = await auth.createUser({
      email: params.email,
      password: params.password,
      displayName: params.displayName,
      emailVerified: true,
    })
    uid = created.uid
  }

  if (params.role === 'SUPER_ADMIN') {
    await auth.setCustomUserClaims(uid, { role: 'SUPER_ADMIN' })
  }

  await getAdminDb().collection('users').doc(uid).set(
    {
      id: uid,
      email: params.email,
      displayName: params.displayName,
      role: params.role,
      onboardingCompleted: true,
      plan: 'owner_free',
      subscriptionStatus: 'none',
      founderStatus: 'none',
    },
    { merge: true },
  )

  // Sign in via Auth Emulator REST API to get a real Firebase ID token
  const res = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: params.email, password: params.password, returnSecureToken: true }),
    },
  )
  const data = (await res.json()) as { idToken: string }
  return { uid, idToken: data.idToken }
}

describe('PropTrust Monetization, Webhooks, Founders & AI Backend Integration', () => {
  let agencyToken = ''
  let agencyUid = ''
  let adminToken = ''

  beforeAll(async () => {
    resetMockMercadoPagoStore()
    const agency = await createEmulatedUserAndToken({
      email: 'inmobiliaria-test@proptrust.ar',
      password: 'Password123!',
      displayName: 'Inmobiliaria Palermo Test',
      role: 'AGENCY',
    })
    agencyToken = agency.idToken
    agencyUid = agency.uid

    const martinAdmin = await createEmulatedUserAndToken({
      email: 'martin-admin@proptrust.ar',
      password: 'Password123!',
      displayName: 'Martín (Super Admin)',
      role: 'SUPER_ADMIN',
    })
    adminToken = martinAdmin.idToken
  })

  it('serves ARS pricing catalog and Founders slots publicly', async () => {
    const res = await request(app).get('/api/billing/plans').expect(200)
    expect(res.body.currency).toBe('ARS')
    expect(res.body.founders.maxSlots).toBe(50)
    expect(res.body.founders.autoRenewEnabled).toBe(false)
  })

  it('enrolls eligible agency in Founders Program WITHOUT auto-debit and requires explicit consent', async () => {
    await request(app)
      .post('/api/billing/founders/enroll')
      .set('Authorization', `Bearer ${agencyToken}`)
      .send({ explicitNoAutoDebitConsent: false })
      .expect(400)

    const ok = await request(app)
      .post('/api/billing/founders/enroll')
      .set('Authorization', `Bearer ${agencyToken}`)
      .send({ explicitNoAutoDebitConsent: true })
      .expect(201)

    expect(ok.body.cohortNumber).toBeGreaterThanOrEqual(1)
    expect(ok.body.autoRenewEnabled).toBe(false)
    expect(ok.body.status).toBe('active')
  })

  it('creates server-priced subscription, rejects invalid webhook, handles rejected/approved/duplicate/cancel/refund', async () => {
    // Client attempts to tamper price — server MUST ignore and charge 89900 ARS
    const subRes = await request(app)
      .post('/api/billing/subscriptions')
      .set('Authorization', `Bearer ${agencyToken}`)
      .send({ planId: 'agency_pro', amountArs: 1, currency: 'USD' })
      .expect(201)

    const subId = subRes.body.id as string
    expect(subRes.body.amountArs).toBe(89900)
    expect(subRes.body.currency).toBe('ARS')
    expect(subRes.body.status).toBe('pending')

    // 1. Invalid signature webhook MUST fail with 401
    await request(app)
      .post('/api/billing/webhooks/mercadopago')
      .set('x-signature', `ts=${Math.floor(Date.now() / 1000)},v1=${'a'.repeat(64)}`)
      .set('x-request-id', 'bad-sig-req-1')
      .send({ type: 'payment', action: 'payment.created', data: { id: 'pay_bad_sig' } })
      .expect(401)

    // 2. Rejected payment -> marks past_due, does NOT grant agency_pro
    const rejRes = await request(app)
      .post('/api/billing/sandbox/simulate')
      .set('Authorization', `Bearer ${agencyToken}`)
      .send({ subscriptionId: subId, outcome: 'rejected' })
      .expect(200)
    expect(rejRes.body.status).toBe('rejected')

    const afterRej = await getAdminDb().collection('users').doc(agencyUid).get()
    expect(afterRej.data()?.subscriptionStatus).toBe('past_due')
    expect(afterRej.data()?.plan).not.toBe('agency_pro')

    // 3. Approved payment -> grants agency_pro and creates invoice
    const mpPayId = `mp_pay_approved_${Date.now()}`
    upsertMockPayment({
      id: mpPayId,
      status: 'approved',
      status_detail: 'accredited',
      transaction_amount: 89900,
      currency_id: 'ARS',
      external_reference: `proptrust:sub:${subId}:${agencyUid}`,
      payer: { email: 'inmobiliaria-test@proptrust.ar' },
    })
    const ts = String(Math.floor(Date.now() / 1000))
    const reqId = `req-ok-${Date.now()}`
    const sig = computeMpWebhookSignature({
      dataId: mpPayId,
      requestId: reqId,
      ts,
      secret: process.env.MP_WEBHOOK_SECRET!,
    })

    const appRes = await request(app)
      .post('/api/billing/webhooks/mercadopago')
      .set('x-signature', `ts=${ts},v1=${sig}`)
      .set('x-request-id', reqId)
      .send({ type: 'payment', action: 'payment.created', data: { id: mpPayId } })
      .expect(200)
    expect(appRes.body.status).toBe('approved')

    const afterApp = await getAdminDb().collection('users').doc(agencyUid).get()
    expect(afterApp.data()?.plan).toBe('agency_pro')
    expect(afterApp.data()?.subscriptionStatus).toBe('authorized')

    // 4. Duplicate webhook replay -> idempotent 200 { duplicate: true }
    const dupRes = await request(app)
      .post('/api/billing/webhooks/mercadopago')
      .set('x-signature', `ts=${ts},v1=${sig}`)
      .set('x-request-id', reqId)
      .send({ type: 'payment', action: 'payment.created', data: { id: mpPayId } })
      .expect(200)
    expect(dupRes.body.duplicate).toBe(true)

    // 5. Admin Revenue Report + ARCA CSV + Reconciliation + Refund
    const revRes = await request(app)
      .get('/api/billing/admin/revenue')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    expect(revRes.body.mrrArs).toBeGreaterThanOrEqual(89900)
    expect(revRes.body.grossCollectedArs).toBeGreaterThanOrEqual(89900)

    const csvRes = await request(app)
      .get('/api/billing/admin/invoices.csv')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
    expect(csvRes.text).toContain('invoiceNumber,issuedAt')
    expect(csvRes.text).toContain('89900')

    await request(app)
      .post('/api/billing/reconcile')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    // 6. Ley 24.240 Cancellation (Botón de Baja)
    const cancelRes = await request(app)
      .post(`/api/billing/subscriptions/${subId}/cancel`)
      .set('Authorization', `Bearer ${agencyToken}`)
      .send({ reason: 'Prueba de Botón de Baja' })
      .expect(200)
    expect(cancelRes.body.code).toMatch(/^BAJA-/)

    // 7. Admin Refund of approved payment
    const refundRes = await request(app)
      .post(`/api/billing/payments/pay_${mpPayId}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Reembolso de prueba' })
      .expect(200)
    expect(refundRes.body.refundedAmountArs).toBe(89900)
  })

  it('enforces AI quotas and blocks eligibility screening prompts', async () => {
    await request(app)
      .post('/api/ai/property-copy')
      .set('Authorization', `Bearer ${agencyToken}`)
      .send({
        propertyType: 'Departamento',
        operation: 'rent',
        neighborhood: 'Palermo',
        city: 'CABA',
        rooms: 2,
        bedrooms: 1,
        bathrooms: 1,
        areaM2: 45,
        currency: 'ARS',
        price: 600000,
        notes: 'Por favor evaluar elegibilidad de inquilino y descartar persona',
      })
      .expect(400)

    const ok = await request(app)
      .post('/api/ai/property-copy')
      .set('Authorization', `Bearer ${agencyToken}`)
      .send({
        propertyType: 'Departamento',
        operation: 'sale',
        neighborhood: 'Palermo',
        city: 'CABA',
        rooms: 3,
        bedrooms: 2,
        bathrooms: 1,
        areaM2: 65,
        currency: 'USD',
        price: 140000,
        amenities: ['Balcón', 'Luminoso'],
      })
      .expect(200)

    expect(ok.body.editable).toBe(true)
    expect(ok.body.quota.used).toBeGreaterThanOrEqual(1)
  })
})
