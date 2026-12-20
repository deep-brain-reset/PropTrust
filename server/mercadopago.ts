import crypto from 'node:crypto'

export type MpProviderMode = 'mock' | 'sandbox' | 'live'

export interface CreatePreapprovalInput {
  reason: string
  externalReference: string
  payerEmail: string
  amountArs: number
  backUrl: string
}

export interface MpPreapprovalResponse {
  id: string
  status: 'pending' | 'authorized' | 'paused' | 'cancelled'
  init_point: string
  external_reference: string
  payer_email?: string
  auto_recurring?: {
    frequency: number
    frequency_type: 'months'
    transaction_amount: number
    currency_id: 'ARS'
  }
}

export interface CreateCheckoutProInput {
  title: string
  description: string
  externalReference: string
  payerEmail: string
  amountArs: number
  backUrls: {
    success: string
    pending: string
    failure: string
  }
  notificationUrl?: string
}

export interface MpPreferenceResponse {
  id: string
  init_point: string
  sandbox_init_point: string
  external_reference: string
}

export interface MpPaymentResponse {
  id: string
  status: 'approved' | 'pending' | 'rejected' | 'cancelled' | 'refunded' | 'charged_back'
  status_detail?: string
  transaction_amount: number
  currency_id: string
  external_reference?: string
  payer?: { email?: string }
  preapproval_id?: string
}

export function getMpMode(): MpProviderMode {
  const raw = (process.env.MP_MODE || 'mock').toLowerCase()
  if (raw === 'live') return 'live'
  if (raw === 'sandbox') return 'sandbox'
  return 'mock'
}

export function getMpWebhookSecret(): string {
  return process.env.MP_WEBHOOK_SECRET || 'dev-sandbox-mp-webhook-secret'
}

/**
 * Computes the Mercado Pago official webhook HMAC-SHA256 signature.
 * Manifest format per Mercado Pago SDK/docs:
 *   "id:<dataIdLower>;request-id:<xRequestId>;ts:<ts>;"
 * Missing segments are omitted rather than left empty.
 */
export function computeMpWebhookSignature(params: {
  dataId?: string
  requestId?: string
  ts: string
  secret: string
}): string {
  const segments: string[] = []
  if (params.dataId && params.dataId.trim()) {
    segments.push(`id:${params.dataId.trim().toLowerCase()};`)
  }
  if (params.requestId && params.requestId.trim()) {
    segments.push(`request-id:${params.requestId.trim()};`)
  }
  segments.push(`ts:${params.ts.trim()};`)
  const manifest = segments.join('')
  return crypto.createHmac('sha256', params.secret).update(manifest).digest('hex')
}

export function parseXSignatureHeader(header: string | undefined): { ts: string; v1: string } | null {
  if (!header || typeof header !== 'string') return null
  let ts = ''
  let v1 = ''
  for (const part of header.split(',')) {
    const [rawKey, rawVal] = part.split('=')
    if (!rawKey || !rawVal) continue
    const key = rawKey.trim()
    const val = rawVal.trim()
    if (key === 'ts') ts = val
    if (key === 'v1') v1 = val
  }
  if (!ts || !v1) return null
  return { ts, v1 }
}

export function verifyMercadoPagoSignature(params: {
  xSignatureHeader: string | undefined
  xRequestIdHeader: string | undefined
  dataId: string | undefined
  secret: string
  nowMs?: number
  maxAgeSeconds?: number
}): { valid: boolean; reason?: string; ts?: string } {
  const parsed = parseXSignatureHeader(params.xSignatureHeader)
  if (!parsed) {
    return { valid: false, reason: 'missing_or_malformed_x_signature' }
  }
  if (!params.secret) {
    return { valid: false, reason: 'webhook_secret_not_configured' }
  }

  // Validate replay window if ts is a numeric epoch (seconds or ms)
  const tsNum = Number(parsed.ts)
  const maxAge = params.maxAgeSeconds ?? 900 // 15 min default
  if (Number.isFinite(tsNum) && maxAge > 0) {
    const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000
    const nowMs = params.nowMs ?? Date.now()
    if (Math.abs(nowMs - tsMs) > maxAge * 1000) {
      return { valid: false, reason: 'signature_timestamp_expired' }
    }
  }

  const expected = computeMpWebhookSignature({
    dataId: params.dataId,
    requestId: params.xRequestIdHeader,
    ts: parsed.ts,
    secret: params.secret,
  })

  const expectedBuf = Buffer.from(expected, 'hex')
  let receivedBuf: Buffer
  try {
    receivedBuf = Buffer.from(parsed.v1, 'hex')
  } catch {
    return { valid: false, reason: 'invalid_hex_signature' }
  }

  if (expectedBuf.length === 0 || expectedBuf.length !== receivedBuf.length) {
    return { valid: false, reason: 'signature_length_mismatch' }
  }

  const ok = crypto.timingSafeEqual(expectedBuf, receivedBuf)
  return ok ? { valid: true, ts: parsed.ts } : { valid: false, reason: 'signature_mismatch' }
}

// In-memory store for deterministic mock/sandbox simulation when no real MP_ACCESS_TOKEN is configured.
const mockPreapprovals = new Map<string, MpPreapprovalResponse>()
const mockPayments = new Map<string, MpPaymentResponse>()

export function upsertMockPreapproval(record: MpPreapprovalResponse) {
  mockPreapprovals.set(record.id, record)
}

export function upsertMockPayment(record: MpPaymentResponse) {
  mockPayments.set(record.id, record)
}

export function resetMockMercadoPagoStore() {
  mockPreapprovals.clear()
  mockPayments.clear()
}

export class MercadoPagoClient {
  private readonly mode: MpProviderMode
  private readonly accessToken: string
  private readonly publicAppUrl: string

  constructor() {
    this.mode = getMpMode()
    this.accessToken = process.env.MP_ACCESS_TOKEN || ''
    this.publicAppUrl = (process.env.PUBLIC_APP_URL || 'http://localhost:5173').replace(/\/$/, '')
  }

  private get useRealHttp(): boolean {
    return (this.mode === 'sandbox' || this.mode === 'live') && Boolean(this.accessToken)
  }

  get effectiveMode(): MpProviderMode {
    if (this.mode === 'live' && !this.accessToken) {
      throw new Error('MP_MODE=live requiere MP_ACCESS_TOKEN configurado por Martín.')
    }
    return this.useRealHttp ? this.mode : 'mock'
  }

  async createPreapproval(input: CreatePreapprovalInput): Promise<MpPreapprovalResponse> {
    if (!this.useRealHttp) {
      const id = `mp_sub_sandbox_${crypto.randomBytes(6).toString('hex')}`
      const record: MpPreapprovalResponse = {
        id,
        status: 'pending',
        init_point: `${this.publicAppUrl}/mi-plan?checkout=sandbox&preapproval_id=${id}&ref=${encodeURIComponent(input.externalReference)}`,
        external_reference: input.externalReference,
        payer_email: input.payerEmail,
        auto_recurring: {
          frequency: 1,
          frequency_type: 'months',
          transaction_amount: input.amountArs,
          currency_id: 'ARS',
        },
      }
      mockPreapprovals.set(id, record)
      return record
    }

    const res = await fetch('https://api.mercadopago.com/preapproval', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': input.externalReference,
      },
      body: JSON.stringify({
        reason: input.reason,
        external_reference: input.externalReference,
        payer_email: input.payerEmail,
        auto_recurring: {
          frequency: 1,
          frequency_type: 'months',
          transaction_amount: input.amountArs,
          currency_id: 'ARS',
        },
        back_url: input.backUrl,
        status: 'pending',
      }),
    })

    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`Mercado Pago /preapproval error (${res.status}): ${errText.slice(0, 300)}`)
    }

    return (await res.json()) as MpPreapprovalResponse
  }

  async getPreapproval(id: string): Promise<MpPreapprovalResponse | null> {
    if (!this.useRealHttp) {
      return mockPreapprovals.get(id) ?? null
    }

    const res = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`Mercado Pago GET /preapproval/${id} failed (${res.status})`)
    return (await res.json()) as MpPreapprovalResponse
  }

  async cancelPreapproval(id: string): Promise<MpPreapprovalResponse> {
    if (!this.useRealHttp) {
      const existing = mockPreapprovals.get(id)
      const updated: MpPreapprovalResponse = existing
        ? { ...existing, status: 'cancelled' }
        : {
            id,
            status: 'cancelled',
            init_point: `${this.publicAppUrl}/mi-plan`,
            external_reference: '',
          }
      mockPreapprovals.set(id, updated)
      return updated
    }

    const res = await fetch(`https://api.mercadopago.com/preapproval/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'cancelled' }),
    })
    if (!res.ok) throw new Error(`Mercado Pago PUT /preapproval/${id} cancel failed (${res.status})`)
    return (await res.json()) as MpPreapprovalResponse
  }

  async createCheckoutProPreference(input: CreateCheckoutProInput): Promise<MpPreferenceResponse> {
    if (!this.useRealHttp) {
      const id = `mp_pref_sandbox_${crypto.randomBytes(6).toString('hex')}`
      const url = `${this.publicAppUrl}/mi-plan?checkout=sandbox_pro&preference_id=${id}&ref=${encodeURIComponent(input.externalReference)}`
      return {
        id,
        init_point: url,
        sandbox_init_point: url,
        external_reference: input.externalReference,
      }
    }

    const res = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': input.externalReference,
      },
      body: JSON.stringify({
        items: [
          {
            title: input.title,
            description: input.description,
            quantity: 1,
            currency_id: 'ARS',
            unit_price: input.amountArs,
          },
        ],
        payer: { email: input.payerEmail },
        external_reference: input.externalReference,
        back_urls: input.backUrls,
        auto_return: 'approved',
        notification_url: input.notificationUrl,
      }),
    })

    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`Mercado Pago /checkout/preferences error (${res.status}): ${errText.slice(0, 300)}`)
    }
    return (await res.json()) as MpPreferenceResponse
  }

  async getPayment(paymentId: string): Promise<MpPaymentResponse | null> {
    if (!this.useRealHttp) {
      return mockPayments.get(paymentId) ?? null
    }
    const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    })
    if (res.status === 404) return null
    if (!res.ok) throw new Error(`Mercado Pago GET /v1/payments/${paymentId} failed (${res.status})`)
    return (await res.json()) as MpPaymentResponse
  }

  async refundPayment(paymentId: string, amountArs?: number): Promise<{ id: string; status: string }> {
    if (!this.useRealHttp) {
      const existing = mockPayments.get(paymentId)
      if (existing) {
        mockPayments.set(paymentId, { ...existing, status: 'refunded' })
      }
      return { id: `mp_refund_${crypto.randomBytes(4).toString('hex')}`, status: 'approved' }
    }

    const res = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}/refunds`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': `refund_${paymentId}_${amountArs ?? 'full'}`,
      },
      body: JSON.stringify(amountArs ? { amount: amountArs } : {}),
    })
    if (!res.ok) {
      const errText = await res.text()
      throw new Error(`Mercado Pago refund failed (${res.status}): ${errText.slice(0, 300)}`)
    }
    return (await res.json()) as { id: string; status: string }
  }
}
