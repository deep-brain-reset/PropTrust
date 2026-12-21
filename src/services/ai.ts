import { apiRequest } from './apiClient'

export interface AiInconsistencyFlag {
  severity: 'info' | 'warning'
  field: string
  message: string
}

export interface AiPropertyCopyResponse {
  providerMode: 'gemini' | 'local_fallback'
  editable: boolean
  disclaimer: string
  suggestedTitle: string
  suggestedDescription: string
  suggestedTags: string[]
  inconsistencies: AiInconsistencyFlag[]
  quota: { allowed: boolean; used: number; limit: number; remaining: number }
}

export interface AiCrmReplyResponse {
  providerMode: 'gemini' | 'local_fallback'
  editable: boolean
  suggestedReply: string
  quota: { allowed: boolean; used: number; limit: number; remaining: number }
}

export function requestAiPropertyCopy(payload: {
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
}) {
  return apiRequest<AiPropertyCopyResponse>('/api/ai/property-copy', {
    method: 'POST',
    body: payload,
  })
}

export function requestAiInconsistencyCheck(payload: {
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
}) {
  return apiRequest<{ flags: AiInconsistencyFlag[] }>('/api/ai/check-inconsistencies', {
    method: 'POST',
    body: payload,
  })
}

export function requestAiCrmReply(payload: {
  propertyTitle: string
  requesterName: string
  leadMessage: string
  stage: string
}) {
  return apiRequest<AiCrmReplyResponse>('/api/ai/crm-assist', {
    method: 'POST',
    body: payload,
  })
}
