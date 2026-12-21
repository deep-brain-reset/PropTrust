import type {
  BillingPlanId,
  CancellationRequest,
  FounderEnrollment,
  InvoiceRecord,
  PaymentRecord,
  SubscriptionRecord,
  SubscriptionStatus,
} from '../types/domain'
import { apiRequest } from './apiClient'

export interface BillingPlan {
  id: BillingPlanId
  name: string
  audience: string
  monthlyPriceArs: number
  monthlyPriceLabel: string
  maxActiveProperties: number
  monthlyAiQuota: number
  features: string[]
  recurring: boolean
}

export interface BillingAddon {
  id: 'pack_featured_boost' | 'pack_ai_credits'
  name: string
  description: string
  priceArs: number
}

export const billingPlans: BillingPlan[] = [
  {
    id: 'owner_free',
    name: 'Dueño',
    audience: 'Propietarios particulares',
    monthlyPriceArs: 0,
    monthlyPriceLabel: 'Gratis (ARS $0/mes)',
    maxActiveProperties: 2,
    monthlyAiQuota: 5,
    recurring: false,
    features: [
      'Hasta 2 publicaciones activas sin costo',
      'Recepción de consultas y agenda de visitas',
      'Comparador de propuestas de inmobiliarias',
      'Property Score preliminar transparente',
      '5 asistencias de IA por mes para redactar avisos',
    ],
  },
  {
    id: 'agency_basic',
    name: 'Agency Basic',
    audience: 'Corredores independientes e inmobiliarias chicas',
    monthlyPriceArs: 39900,
    monthlyPriceLabel: 'ARS $39.900 / mes',
    maxActiveProperties: 25,
    monthlyAiQuota: 30,
    recurring: true,
    features: [
      'Hasta 25 propiedades activas simultáneas',
      'Perfil profesional verificado y Trust Score',
      'CRM de leads y agenda de visitas',
      'Hasta 15 propuestas/mes en marketplace inverso',
      '30 usos/mes de asistente IA + detector de inconsistencias',
    ],
  },
  {
    id: 'agency_pro',
    name: 'Agency Pro',
    audience: 'Equipos comerciales e inmobiliarias en crecimiento',
    monthlyPriceArs: 89900,
    monthlyPriceLabel: 'ARS $89.900 / mes',
    maxActiveProperties: 120,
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
  {
    id: 'agency_enterprise',
    name: 'Agency Enterprise',
    audience: 'Redes y grandes inmobiliarias',
    monthlyPriceArs: 199000,
    monthlyPriceLabel: 'ARS $199.000 / mes',
    maxActiveProperties: 1000,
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
]

export const billingAddons: BillingAddon[] = [
  {
    id: 'pack_featured_boost',
    name: 'Visibilidad Destacada (30 días)',
    description: 'Etiqueta transparente "Destacado" durante 30 días. No altera Property Score ni Trust Score.',
    priceArs: 19900,
  },
  {
    id: 'pack_ai_credits',
    name: 'Pack +100 usos Asistente IA',
    description: 'Suma 100 asistencias adicionales para redacción editable, control de avisos y respuestas CRM.',
    priceArs: 14900,
  },
]

export interface PublicBillingOverview {
  provider: 'mercadopago'
  mode: 'mock' | 'sandbox' | 'live'
  currency: 'ARS'
  beneficiaryNote: string
  founders: {
    maxSlots: number
    usedSlots: number
    remainingSlots: number
    durationDays: number
    autoRenewEnabled: false
  }
}

export interface UserBillingDashboard {
  plan: BillingPlanId
  subscriptionStatus: SubscriptionStatus
  founder: FounderEnrollment | null
  subscriptions: SubscriptionRecord[]
  payments: PaymentRecord[]
  invoices: InvoiceRecord[]
  cancellations: CancellationRequest[]
  providerMode: 'mock' | 'sandbox' | 'live'
}

export interface AdminRevenueReport {
  providerMode: 'mock' | 'sandbox' | 'live'
  beneficiaryLegalName: string
  mrrArs: number
  activeSubscriptionsCount: number
  subscriptionsByPlan: {
    agency_basic: number
    agency_pro: number
    agency_enterprise: number
  }
  grossCollectedArs: number
  totalRefundedArs: number
  estimatedMpFeesArs: number
  estimatedNetBeforeTaxesArs: number
  approvedPaymentsCount: number
  failedPaymentsCount: number
  refundedPaymentsCount: number
  pendingArcaInvoicesCount: number
  founders: {
    usedSlots: number
    maxSlots: number
    activeCount: number
  }
  subscriptions: SubscriptionRecord[]
  payments: PaymentRecord[]
  invoices: InvoiceRecord[]
}

export function fetchPublicBillingOverview() {
  return apiRequest<PublicBillingOverview>('/api/billing/plans', { requireAuth: false })
}

export function enrollInFoundersProgram(explicitNoAutoDebitConsent: boolean) {
  return apiRequest<FounderEnrollment>('/api/billing/founders/enroll', {
    method: 'POST',
    body: { explicitNoAutoDebitConsent },
  })
}

export function fetchMyBilling() {
  return apiRequest<UserBillingDashboard>('/api/billing/me')
}

export function startPlanSubscription(planId: Exclude<BillingPlanId, 'owner_free'>) {
  return apiRequest<SubscriptionRecord>('/api/billing/subscriptions', {
    method: 'POST',
    body: { planId },
  })
}

export function startAddonCheckout(addonId: BillingAddon['id']) {
  return apiRequest<{ id: string; initPoint: string; amountArs: number }>('/api/billing/checkout-pro', {
    method: 'POST',
    body: { addonId },
  })
}

export function simulateSandboxBillingEvent(
  subscriptionId: string,
  outcome: 'approved' | 'rejected' | 'cancelled' | 'refunded' | 'duplicate' | 'invalid_signature',
) {
  return apiRequest<Record<string, unknown>>('/api/billing/sandbox/simulate', {
    method: 'POST',
    body: { subscriptionId, outcome },
  })
}

export function cancelSubscription(subscriptionId: string, reason: string) {
  return apiRequest<CancellationRequest>(`/api/billing/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
    method: 'POST',
    body: { reason },
  })
}

export function submitArrepentimiento(subscriptionId: string, reason: string) {
  return apiRequest<CancellationRequest>('/api/billing/arrepentimiento', {
    method: 'POST',
    body: { subscriptionId, reason },
  })
}

export function fetchAdminRevenue() {
  return apiRequest<AdminRevenueReport>('/api/billing/admin/revenue')
}

export function runAdminReconciliation() {
  return apiRequest<{ checked: number; updated: number; foundersExpired: number; reconciledAt: string }>(
    '/api/billing/reconcile',
    { method: 'POST' },
  )
}

export function refundPaymentAdmin(paymentId: string, reason: string) {
  return apiRequest<{ paymentId: string; mpRefundId: string; refundedAmountArs: number }>(
    `/api/billing/payments/${encodeURIComponent(paymentId)}/refund`,
    { method: 'POST', body: { reason } },
  )
}

export function downloadAdminInvoicesCsv() {
  return apiRequest<string>('/api/billing/admin/invoices.csv')
}
