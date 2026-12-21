import { collection, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { apiRequest } from './apiClient'
import type { AuditLogRecord, ProfessionalProfile, VerificationStatus, VerifiedTransaction } from '../types/domain'

export async function listPendingProfessionalVerifications() {
  if (!db) return [] as ProfessionalProfile[]
  const q = query(collection(db, 'professionals'), where('verificationStatus', '==', 'pending'), limit(50))
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as ProfessionalProfile[]
}

export async function reviewProfessionalVerification(
  professionalId: string,
  reviewerId: string,
  status: Extract<VerificationStatus, 'verified' | 'rejected'>,
  rejectionReason?: string,
) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  await updateDoc(doc(db, 'professionals', professionalId), {
    verificationStatus: status,
    verifiedAt: status === 'verified' ? serverTimestamp() : null,
    verifiedBy: reviewerId,
    verificationRejectionReason: status === 'rejected' ? (rejectionReason || '').trim().slice(0, 500) : null,
    updatedAt: serverTimestamp(),
  })
}

export async function listPendingTransactions() {
  if (!db) return [] as VerifiedTransaction[]
  const q = query(collection(db, 'transactions'), where('status', '==', 'pending'), limit(50))
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as VerifiedTransaction[]
}

export async function verifyTransactionViaServer(transactionId: string, status: 'verified' | 'rejected') {
  return apiRequest<{ ok: boolean; id: string; status: string }>(`/api/admin/transactions/${encodeURIComponent(transactionId)}/verify`, {
    method: 'POST',
    body: { status },
  })
}

export async function listRecentAuditLogs(max = 30) {
  if (!db) return [] as AuditLogRecord[]
  const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(Math.min(max, 50)))
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as AuditLogRecord[]
}

export async function getAdminOperationalCounts() {
  if (!db) {
    return {
      pendingVerifications: 0,
      pendingTransactions: 0,
      verifiedProfessionals: 0,
      publishedProperties: 0,
    }
  }
  const [verifSnap, txSnap, profSnap, propSnap] = await Promise.all([
    getDocs(query(collection(db, 'professionals'), where('verificationStatus', '==', 'pending'), limit(50))),
    getDocs(query(collection(db, 'transactions'), where('status', '==', 'pending'), limit(50))),
    getDocs(query(collection(db, 'professionals'), where('verificationStatus', '==', 'verified'), limit(50))),
    getDocs(query(collection(db, 'properties'), where('status', '==', 'published'), limit(50))),
  ])

  return {
    pendingVerifications: verifSnap.size,
    pendingTransactions: txSnap.size,
    verifiedProfessionals: profSnap.size,
    publishedProperties: propSnap.size,
  }
}
