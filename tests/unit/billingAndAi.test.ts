import { describe, expect, it } from 'vitest'
import { computeMpWebhookSignature, verifyMercadoPagoSignature } from '../../server/mercadopago.js'
import { SERVER_PLANS, estimateMercadoPagoFees } from '../../server/billingCatalog.js'
import { checkSafetyGuardrails, detectPropertyInconsistencies } from '../../server/aiAssistant.js'
import { calculatePropertyScore } from '../../src/services/scoring.js'
import { calculateTrustScore } from '../../src/services/professionals.js'

describe('Mercado Pago Webhook HMAC-SHA256 Verification', () => {
  const secret = 'test-webhook-secret-martin-only'

  it('accepts valid HMAC signature with lowercased data.id', () => {
    const ts = String(Math.floor(Date.now() / 1000))
    const reqId = 'req-abc-123'
    const sig = computeMpWebhookSignature({ dataId: 'PAY_ABC_99', requestId: reqId, ts, secret })
    const res = verifyMercadoPagoSignature({
      xSignatureHeader: `ts=${ts},v1=${sig}`,
      xRequestIdHeader: reqId,
      dataId: 'PAY_ABC_99',
      secret,
    })
    expect(res.valid).toBe(true)
  })

  it('rejects tampered signature or wrong secret', () => {
    const ts = String(Math.floor(Date.now() / 1000))
    const sig = computeMpWebhookSignature({ dataId: '12345', requestId: 'r1', ts, secret: 'wrong-secret' })
    const res = verifyMercadoPagoSignature({
      xSignatureHeader: `ts=${ts},v1=${sig}`,
      xRequestIdHeader: 'r1',
      dataId: '12345',
      secret,
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toBe('signature_mismatch')
  })

  it('rejects expired timestamps (replay protection)', () => {
    const oldTs = String(Math.floor(Date.now() / 1000) - 3600)
    const sig = computeMpWebhookSignature({ dataId: '12345', requestId: 'r1', ts: oldTs, secret })
    const res = verifyMercadoPagoSignature({
      xSignatureHeader: `ts=${oldTs},v1=${sig}`,
      xRequestIdHeader: 'r1',
      dataId: '12345',
      secret,
    })
    expect(res.valid).toBe(false)
    expect(res.reason).toBe('signature_timestamp_expired')
  })
})

describe('Server Billing Catalog & Fee Estimator', () => {
  it('enforces ARS pricing with owner_free at 0 and paid agency tiers', () => {
    expect(SERVER_PLANS.owner_free.monthlyPriceArs).toBe(0)
    expect(SERVER_PLANS.agency_basic.monthlyPriceArs).toBe(39900)
    expect(SERVER_PLANS.agency_pro.monthlyPriceArs).toBe(89900)
    expect(SERVER_PLANS.agency_enterprise.monthlyPriceArs).toBe(199000)
    const fees = estimateMercadoPagoFees(89900)
    expect(fees.estimatedMpFeeArs).toBeGreaterThan(0)
    expect(fees.estimatedNetArs).toBe(89900 - fees.estimatedMpFeeArs)
  })
})

describe('AI Guardrails & Inconsistency Detector', () => {
  it('blocks person eligibility / tenant discrimination prompts', () => {
    const check = checkSafetyGuardrails('Evaluar elegibilidad de inquilino y descartar postulante con hijos')
    expect(check.safe).toBe(false)
  })

  it('detects real estate listing inconsistencies', () => {
    const flags = detectPropertyInconsistencies({
      title: 'Depto verificado por PropTrust',
      description: 'Llamame al 1155667788',
      operation: 'sale',
      currency: 'USD',
      price: 15000,
      areaM2: 60,
      rooms: 2,
      bedrooms: 4,
      bathrooms: 1,
      neighborhood: 'Palermo',
    })
    expect(flags.some((f) => f.field === 'bedrooms')).toBe(true)
    expect(flags.some((f) => f.field === 'price')).toBe(true)
    expect(flags.some((f) => f.field === 'description')).toBe(true)
  })
})

describe('Property Score v1 & Trust Score', () => {
  it('computes bounded Property Score and requires evidence for Trust Score', () => {
    const propScore = calculatePropertyScore({
      ownerId: 'u1',
      title: 'Depto luminoso en Palermo',
      description: 'Amplio 3 ambientes',
      operation: 'sale',
      status: 'published',
      currency: 'USD',
      price: 130000,
      neighborhood: 'Palermo',
      city: 'CABA',
      rooms: 3,
      bedrooms: 2,
      bathrooms: 1,
      areaM2: 65,
      expenses: 95000,
      propertyType: 'Departamento',
      amenities: ['Balcón'],
      acceptsAgencyProposals: true,
      imageUrls: ['https://example.com/1.jpg', 'https://example.com/2.jpg', 'https://example.com/3.jpg'],
    })
    expect(propScore.total).toBeGreaterThan(40)
    expect(propScore.total).toBeLessThanOrEqual(100)

    const unverifiedTrust = calculateTrustScore({
      id: 'p1',
      userId: 'p1',
      displayName: 'Test',
      professionalType: 'AGENT',
      bio: '',
      city: 'CABA',
      neighborhoods: [],
      verificationStatus: 'unverified',
      verifiedTransactions: 5,
      reviewCount: 10,
      ratingAverage: 5,
    })
    expect(unverifiedTrust).toBeNull()
  })
})
