import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { ProfessionalReview, PropertyOperation, VerifiedTransaction } from '../types/domain'

export function calculateTrustScore(input: {
  verified: boolean
  verifiedTransactions: number
  reviewCount: number
  ratingAverage?: number | null
  responseRate?: number | null
}) {
  if (!input.verified || (input.verifiedTransactions < 1 && input.reviewCount < 3)) return null
  const transactions = Math.min(input.verifiedTransactions / 10, 1) * 35
  const reviews = input.ratingAverage == null ? 0 : Math.max(0, Math.min(input.ratingAverage / 5, 1)) * 40
  const response = input.responseRate == null ? 0 : Math.max(0, Math.min(input.responseRate / 100, 1)) * 25
  return Math.round(transactions + reviews + response)
}

export async function createReview(input: Omit<ProfessionalReview, 'id' | 'createdAt' | 'updatedAt'>) {
  if (!db) throw new Error('Firebase no está configurado.')
  if (input.authorId === input.professionalId) throw new Error('No podés publicar una reseña sobre tu propio perfil.')
  const rating = Math.round(input.rating)
  if (rating < 1 || rating > 5) throw new Error('La calificación debe estar entre 1 y 5.')
  const comment = input.comment.trim()
  if (comment.length < 10) throw new Error('La reseña debe tener al menos 10 caracteres.')
  if (comment.length > 1500) throw new Error('La reseña no puede superar 1.500 caracteres.')

  // Deterministic document ID prevents duplicate reviews at Firestore rule level
  const reviewId =
    input.verifiedTransaction && input.transactionId
      ? `tx_${input.transactionId}_${input.authorId}`
      : `prof_${input.professionalId}_${input.authorId}`

  const ref = doc(db, 'reviews', reviewId)

  const payload: Record<string, unknown> = {
    professionalId: input.professionalId,
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 120),
    rating,
    comment,
    verifiedTransaction: Boolean(input.verifiedTransaction),
    status: 'published',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
  if (input.transactionId) payload.transactionId = input.transactionId

  await setDoc(ref, payload)
  return reviewId
}

export async function submitTransactionClaim(input: {
  propertyId: string
  professionalId: string
  clientId: string
  operation: PropertyOperation
  closedAt: string
  evidenceNote?: string
}) {
  if (!db) throw new Error('Firebase no está configurado.')
  if (input.clientId === input.professionalId) {
    throw new Error('El cliente no puede coincidir con el profesional.')
  }
  const ref = await addDoc(collection(db, 'transactions'), {
    propertyId: input.propertyId.trim(),
    professionalId: input.professionalId,
    clientId: input.clientId.trim(),
    operation: input.operation,
    status: 'pending',
    closedAt: input.closedAt.trim(),
    evidenceNote: (input.evidenceNote || '').trim().slice(0, 1500),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return ref.id
}

export async function listProfessionalReviews(professionalId: string) {
  if (!db) return [] as ProfessionalReview[]
  const snapshot = await getDocs(
    query(
      collection(db, 'reviews'),
      where('professionalId', '==', professionalId),
      where('status', '==', 'published'),
      limit(50),
    ),
  )
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as ProfessionalReview[]
}

export async function listVerifiedTransactions(professionalId: string) {
  if (!db) return [] as VerifiedTransaction[]
  const snapshot = await getDocs(
    query(
      collection(db, 'transactions'),
      where('professionalId', '==', professionalId),
      where('status', '==', 'verified'),
      limit(50),
    ),
  )
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as VerifiedTransaction[]
}

export async function listClientVerifiedTransactions(clientId: string, professionalId: string) {
  if (!db) return [] as VerifiedTransaction[]
  const snapshot = await getDocs(
    query(
      collection(db, 'transactions'),
      where('clientId', '==', clientId),
      where('professionalId', '==', professionalId),
      where('status', '==', 'verified'),
      limit(20),
    ),
  )
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as VerifiedTransaction[]
}
