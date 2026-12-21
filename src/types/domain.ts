export type UserRole = 'BUYER' | 'OWNER' | 'AGENT' | 'AGENCY' | 'ADMIN' | 'SUPER_ADMIN'

export type PropertyStatus = 'draft' | 'published' | 'paused' | 'reserved' | 'closed'
export type PropertyOperation = 'sale' | 'rent' | 'temporary'
export type LeadStage = 'new' | 'contacted' | 'visit' | 'negotiation' | 'reservation' | 'closed' | 'lost'
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected'

export type BillingPlanId = 'owner_free' | 'agency_basic' | 'agency_pro' | 'agency_enterprise'
export type SubscriptionStatus =
  | 'none'
  | 'pending'
  | 'authorized'
  | 'past_due'
  | 'paused'
  | 'cancelled'
  | 'refunded'
  | 'founder_active'
  | 'founder_expired'

export type FounderStatus = 'none' | 'active' | 'expired' | 'revoked'

export interface UserProfile {
  id: string
  email: string
  displayName: string
  role: UserRole
  photoURL?: string
  onboardingCompleted?: boolean
  acceptedTermsAt?: unknown
  acceptedPrivacyAt?: unknown
  privacyVersion?: string
  plan?: BillingPlanId
  subscriptionStatus?: SubscriptionStatus
  subscriptionId?: string | null
  founderStatus?: FounderStatus
  founderCohortNumber?: number | null
  founderExpiresAt?: string | null
  agencyId?: string | null
  createdAt?: unknown
  updatedAt?: unknown
}

export interface AgencyRecord {
  id?: string
  ownerId: string
  name: string
  memberIds: string[]
  city: string
  createdAt?: unknown
  updatedAt?: unknown
}

export interface ProfessionalProfile {
  id: string
  userId: string
  displayName: string
  professionalType: 'AGENT' | 'AGENCY'
  bio: string
  city: string
  neighborhoods: string[]
  licenseNumber?: string
  licenseJurisdiction?: string
  verificationStatus: VerificationStatus
  verificationRequestedAt?: unknown
  verifiedAt?: unknown
  verifiedBy?: string
  verificationRejectionReason?: string
  publicEmail?: string
  publicPhone?: string
  website?: string
  logoUrl?: string
  yearsExperience?: number
  verifiedTransactions: number
  reviewCount: number
  ratingAverage?: number | null
  responseRate?: number | null
  averageResponseMinutes?: number | null
  trustScore?: number | null
  founderEligible?: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

export interface ProfessionalVerificationDossier {
  userId: string
  licenseNumber: string
  licenseJurisdiction: string
  documentPaths: string[]
  reviewNotes?: string
  submittedAt?: unknown
  updatedAt?: unknown
}

/**
 * Public-safe property listing document stored in `properties/{propertyId}`.
 * NEVER contains exact street address, floor/unit, owner email/phone, or private notes.
 */
export interface PropertyRecord {
  id?: string
  ownerId: string
  agencyId?: string | null
  title: string
  description: string
  operation: PropertyOperation
  status: PropertyStatus
  currency: 'USD' | 'ARS'
  price: number
  neighborhood: string
  neighborhoodSlug?: string
  city: string
  publicZoneLabel?: string
  rooms: number
  bedrooms: number
  bathrooms: number
  areaM2: number
  expenses?: number
  propertyType: string
  amenities: string[]
  acceptsAgencyProposals: boolean
  imageUrls: string[]
  propertyScore?: number | null
  propertyScoreVersion?: string | null
  verified?: boolean
  featured?: boolean
  createdAt?: unknown
  updatedAt?: unknown
}

/**
 * Strictly private property document stored in `propertyPrivate/{propertyId}`.
 * Readable/writable ONLY by the property owner, authorized agency members, or ADMIN/SUPER_ADMIN.
 */
export interface PropertyPrivateRecord {
  propertyId: string
  ownerId: string
  agencyId?: string | null
  exactAddress: string
  floorUnit?: string
  ownerPhone?: string
  ownerEmail?: string
  privateNotes?: string
  createdAt?: unknown
  updatedAt?: unknown
}

export interface AgencyProposal {
  id?: string
  propertyId: string
  propertyOwnerId?: string
  professionalId: string
  professionalName?: string
  professionalRole?: 'AGENT' | 'AGENCY'
  valuationMin: number
  valuationMax: number
  commissionPct: number
  estimatedDays: number
  strategy: string
  services: string[]
  status: 'sent' | 'accepted' | 'rejected' | 'withdrawn'
  createdAt?: unknown
  updatedAt?: unknown
}

export interface LeadRecord {
  id?: string
  propertyId: string
  propertyTitle: string
  ownerId: string
  agencyId?: string | null
  requesterId: string
  requesterName: string
  requesterEmail: string
  assigneeId: string
  message: string
  stage: LeadStage
  source: 'property_contact' | 'visit_request' | 'manual'
  createdAt?: unknown
  updatedAt?: unknown
}

export interface VisitRequest {
  id?: string
  propertyId: string
  propertyTitle: string
  ownerId: string
  agencyId?: string | null
  requesterId: string
  requesterName: string
  requesterEmail: string
  requestedDate: string
  requestedTime: string
  notes?: string
  status: 'pending' | 'confirmed' | 'rejected' | 'completed' | 'cancelled'
  createdAt?: unknown
  updatedAt?: unknown
}

export interface VerifiedTransaction {
  id?: string
  propertyId: string
  professionalId: string
  clientId: string
  operation: PropertyOperation
  status: 'pending' | 'verified' | 'rejected'
  closedAt: string
  evidenceNote?: string
  verifiedAt?: unknown
  verifiedBy?: string
  createdAt?: unknown
  updatedAt?: unknown
}

export interface ProfessionalReview {
  id?: string
  professionalId: string
  authorId: string
  authorName: string
  transactionId?: string
  rating: number
  comment: string
  verifiedTransaction: boolean
  status: 'published' | 'hidden' | 'flagged'
  createdAt?: unknown
  updatedAt?: unknown
}

export interface FavoriteRecord {
  id?: string
  userId: string
  propertyId: string
  createdAt?: unknown
}

export interface SubscriptionRecord {
  id: string
  userId: string
  userEmail: string
  planId: BillingPlanId
  provider: 'mercadopago'
  providerMode: 'sandbox' | 'live' | 'mock'
  mpPreapprovalId: string
  status: SubscriptionStatus
  amountArs: number
  currency: 'ARS'
  initPoint?: string
  currentPeriodStart?: string | null
  currentPeriodEnd?: string | null
  cancelAtPeriodEnd?: boolean
  cancellationCode?: string | null
  cancelledAt?: string | null
  lastPaymentId?: string | null
  lastWebhookEventId?: string | null
  createdAt: string
  updatedAt: string
}

export interface PaymentRecord {
  id: string
  userId: string
  subscriptionId?: string | null
  orderId?: string | null
  planId?: BillingPlanId | null
  addonId?: string | null
  provider: 'mercadopago'
  mpPaymentId: string
  status: 'approved' | 'pending' | 'rejected' | 'cancelled' | 'refunded' | 'charged_back'
  amountArs: number
  estimatedMpFeeArs: number
  estimatedNetArs: number
  currency: 'ARS'
  payerEmail?: string
  statusDetail?: string
  refundedAmountArs?: number
  refundedAt?: string | null
  createdAt: string
  updatedAt: string
}

export interface InvoiceRecord {
  id: string
  invoiceNumber: string
  userId: string
  paymentId: string
  subscriptionId?: string | null
  description: string
  amountArs: number
  currency: 'ARS'
  fiscalStatus: 'pending_arca_emission' | 'emitted' | 'credit_note_needed'
  arcaVoucherNumber?: string | null
  issuedAt: string
  beneficiaryLegalName: string
}

export interface FounderEnrollment {
  userId: string
  userEmail: string
  displayName: string
  cohortNumber: number
  status: FounderStatus
  autoRenewEnabled: false
  startedAt: string
  expiresAt: string
  consentNote: string
}

export interface CancellationRequest {
  id: string
  userId: string
  subscriptionId?: string | null
  type: 'baja_suscripcion' | 'arrepentimiento_10_dias'
  code: string
  reason?: string
  status: 'processed' | 'pending_refund_review'
  createdAt: string
}

export interface AuditLogRecord {
  id?: string
  actorId: string
  action: string
  targetType: string
  targetId: string
  metadata?: Record<string, unknown>
  createdAt: string
}
