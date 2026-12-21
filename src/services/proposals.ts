import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { AgencyProposal, PropertyRecord } from '../types/domain'

export async function listOpenOpportunities(max = 30) {
  if (!db) return [] as PropertyRecord[]
  const capped = Math.min(Math.max(1, max), 50)
  const q = query(
    collection(db, 'properties'),
    where('status', '==', 'published'),
    where('acceptsAgencyProposals', '==', true),
    orderBy('createdAt', 'desc'),
    limit(capped),
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as PropertyRecord[]
}

export async function submitProposal(input: AgencyProposal & { propertyOwnerId: string }) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const proposalId = `${input.propertyId}_${input.professionalId}`
  const ref = doc(db, 'proposals', proposalId)

  await setDoc(ref, {
    propertyId: input.propertyId,
    propertyOwnerId: input.propertyOwnerId,
    professionalId: input.professionalId,
    professionalName: input.professionalName || 'Profesional',
    professionalRole: input.professionalRole || 'AGENT',
    valuationMin: Number(input.valuationMin),
    valuationMax: Number(input.valuationMax),
    commissionPct: Number(input.commissionPct),
    estimatedDays: Math.round(Number(input.estimatedDays)),
    strategy: input.strategy.trim(),
    services: input.services.slice(0, 20),
    status: 'sent',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return proposalId
}

export async function listProposalsForProperty(propertyId: string, propertyOwnerId: string) {
  if (!db) return [] as AgencyProposal[]
  const q = query(
    collection(db, 'proposals'),
    where('propertyId', '==', propertyId),
    where('propertyOwnerId', '==', propertyOwnerId),
    orderBy('createdAt', 'desc'),
    limit(50),
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as AgencyProposal[]
}

export async function listMyProposals(professionalId: string) {
  if (!db) return [] as AgencyProposal[]
  const q = query(
    collection(db, 'proposals'),
    where('professionalId', '==', professionalId),
    orderBy('createdAt', 'desc'),
    limit(50),
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as AgencyProposal[]
}

export async function setProposalStatus(proposalId: string, status: 'accepted' | 'rejected' | 'withdrawn') {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  await updateDoc(doc(db, 'proposals', proposalId), { status, updatedAt: serverTimestamp() })
}
