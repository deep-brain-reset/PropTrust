import { addDoc, collection, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { LeadRecord, LeadStage, VisitRequest } from '../types/domain'

export async function createLead(input: LeadRecord) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const ref = await addDoc(collection(db, 'leads'), {
    propertyId: input.propertyId,
    propertyTitle: input.propertyTitle.slice(0, 160),
    ownerId: input.ownerId,
    agencyId: input.agencyId ?? null,
    requesterId: input.requesterId,
    requesterName: input.requesterName.slice(0, 120),
    requesterEmail: input.requesterEmail.slice(0, 254),
    assigneeId: input.assigneeId,
    message: input.message.trim().slice(0, 2000),
    stage: input.stage,
    source: input.source,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return ref.id
}

export async function listAssignedLeads(userId: string) {
  if (!db) return [] as LeadRecord[]
  const q = query(
    collection(db, 'leads'),
    where('assigneeId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(100),
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as LeadRecord[]
}

export async function listRequesterLeads(userId: string) {
  if (!db) return [] as LeadRecord[]
  const q = query(
    collection(db, 'leads'),
    where('requesterId', '==', userId),
    orderBy('createdAt', 'desc'),
    limit(50),
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as LeadRecord[]
}

export async function updateLeadStage(leadId: string, stage: LeadStage) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  await updateDoc(doc(db, 'leads', leadId), { stage, updatedAt: serverTimestamp() })
}

export async function createVisitRequest(input: VisitRequest) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const ref = await addDoc(collection(db, 'visits'), {
    propertyId: input.propertyId,
    propertyTitle: input.propertyTitle.slice(0, 160),
    ownerId: input.ownerId,
    agencyId: input.agencyId ?? null,
    requesterId: input.requesterId,
    requesterName: input.requesterName.slice(0, 120),
    requesterEmail: input.requesterEmail.slice(0, 254),
    requestedDate: input.requestedDate,
    requestedTime: input.requestedTime,
    notes: (input.notes || '').trim().slice(0, 1000),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return ref.id
}

export async function listOwnerVisits(ownerId: string) {
  if (!db) return [] as VisitRequest[]
  const q = query(
    collection(db, 'visits'),
    where('ownerId', '==', ownerId),
    orderBy('createdAt', 'desc'),
    limit(100),
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as VisitRequest[]
}

export async function listRequesterVisits(requesterId: string) {
  if (!db) return [] as VisitRequest[]
  const q = query(
    collection(db, 'visits'),
    where('requesterId', '==', requesterId),
    orderBy('createdAt', 'desc'),
    limit(50),
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as VisitRequest[]
}

export async function updateVisitStatus(visitId: string, status: VisitRequest['status']) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  await updateDoc(doc(db, 'visits', visitId), { status, updatedAt: serverTimestamp() })
}
