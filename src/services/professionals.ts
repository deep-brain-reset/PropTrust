import { collection, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage'
import { db, storage } from '../lib/firebase'
import type { ProfessionalProfile, ProfessionalVerificationDossier } from '../types/domain'

export type ProfessionalEditableInput = Pick<
  ProfessionalProfile,
  | 'displayName'
  | 'professionalType'
  | 'bio'
  | 'city'
  | 'neighborhoods'
  | 'licenseNumber'
  | 'licenseJurisdiction'
  | 'publicEmail'
  | 'publicPhone'
  | 'website'
  | 'logoUrl'
  | 'yearsExperience'
>

const ALLOWED_DOC_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'])

function cleanObject<T extends Record<string, unknown>>(input: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined))
}

export function calculateTrustScore(profile: ProfessionalProfile): number | null {
  const hasEnoughEvidence =
    profile.verificationStatus === 'verified' && (profile.verifiedTransactions >= 1 || profile.reviewCount >= 3)

  if (!hasEnoughEvidence) return null

  let score = 35
  if (profile.verificationStatus === 'verified') score += 20
  score += Math.min(profile.verifiedTransactions * 4, 20)

  if (profile.reviewCount >= 3 && profile.ratingAverage != null) {
    score += Math.round((Math.max(0, Math.min(5, profile.ratingAverage)) / 5) * 15)
  }

  if (profile.responseRate != null) {
    score += Math.round((Math.max(0, Math.min(100, profile.responseRate)) / 100) * 7)
  }

  if (profile.averageResponseMinutes != null && profile.averageResponseMinutes <= 120) score += 3

  return Math.min(100, score)
}

export async function getProfessionalProfile(userId: string) {
  if (!db) return null
  const snap = await getDoc(doc(db, 'professionals', userId))
  if (!snap.exists()) return null
  const profile = { id: snap.id, ...snap.data() } as ProfessionalProfile
  return { ...profile, trustScore: calculateTrustScore(profile) }
}

export async function saveProfessionalProfile(userId: string, input: ProfessionalEditableInput) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const ref = doc(db, 'professionals', userId)
  const existing = await getDoc(ref)

  const sanitized = cleanObject({
    displayName: input.displayName.trim(),
    bio: input.bio.trim(),
    city: input.city.trim(),
    neighborhoods: input.neighborhoods.slice(0, 25),
    licenseNumber: input.licenseNumber?.trim() || null,
    licenseJurisdiction: input.licenseJurisdiction?.trim() || null,
    publicEmail: input.publicEmail?.trim() || null,
    publicPhone: input.publicPhone?.trim() || null,
    website: input.website?.trim() || null,
    logoUrl: input.logoUrl?.trim() || null,
    yearsExperience: input.yearsExperience != null && Number.isFinite(input.yearsExperience) ? input.yearsExperience : null,
  })

  if (existing.exists()) {
    await setDoc(ref, { ...sanitized, updatedAt: serverTimestamp() }, { merge: true })
  } else {
    await setDoc(ref, {
      ...sanitized,
      userId,
      professionalType: input.professionalType,
      verificationStatus: 'unverified',
      verifiedTransactions: 0,
      reviewCount: 0,
      ratingAverage: null,
      responseRate: null,
      averageResponseMinutes: null,
      trustScore: null,
      founderEligible: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  }
}

export async function uploadVerificationDocument(
  userId: string,
  file: File,
  licenseNumber: string,
  licenseJurisdiction: string,
): Promise<string> {
  if (!db || !storage) throw new Error('Firebase no está configurado todavía.')
  if (!ALLOWED_DOC_TYPES.has(file.type)) {
    throw new Error('Formato no permitido. Subí PDF, JPG, PNG o WebP de tu matrícula o constancia.')
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('El documento supera el máximo de 10 MB.')
  }
  if (!licenseNumber.trim() || !licenseJurisdiction.trim()) {
    throw new Error('Ingresá número de matrícula y jurisdicción antes de subir el comprobante.')
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
  const path = `verifications/${userId}/${Date.now()}-${safeName}`
  const objectRef = storageRef(storage, path)
  await uploadBytes(objectRef, file, { contentType: file.type })

  const dossierRef = doc(db, 'professionalVerifications', userId)
  const existing = await getDoc(dossierRef)
  const prevPaths = existing.exists() ? ((existing.data().documentPaths as string[]) || []) : []
  const nextPaths = [...prevPaths, path].slice(-5)

  await setDoc(dossierRef, {
    userId,
    licenseNumber: licenseNumber.trim(),
    licenseJurisdiction: licenseJurisdiction.trim(),
    documentPaths: nextPaths,
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  return path
}

export async function getVerificationDossier(userId: string): Promise<ProfessionalVerificationDossier | null> {
  if (!db) return null
  const snap = await getDoc(doc(db, 'professionalVerifications', userId))
  return snap.exists() ? (snap.data() as ProfessionalVerificationDossier) : null
}

export async function getVerificationDocumentUrl(storagePath: string): Promise<string> {
  if (!storage) throw new Error('Storage no configurado.')
  return getDownloadURL(storageRef(storage, storagePath))
}

export async function requestProfessionalVerification(userId: string) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const ref = doc(db, 'professionals', userId)
  const snap = await getDoc(ref)
  if (!snap.exists()) throw new Error('Completá el perfil profesional primero.')
  const data = snap.data() as ProfessionalProfile
  if (!data.licenseNumber || !data.licenseJurisdiction) {
    throw new Error('Ingresá matrícula y jurisdicción antes de solicitar revisión.')
  }
  if (data.verificationStatus === 'verified') return

  await setDoc(
    ref,
    {
      verificationStatus: 'pending',
      verificationRequestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
}

export async function listVerifiedProfessionals(max = 24) {
  if (!db) return [] as ProfessionalProfile[]
  const capped = Math.min(Math.max(1, max), 50)
  const q = query(collection(db, 'professionals'), where('verificationStatus', '==', 'verified'), limit(capped))
  const snap = await getDocs(q)
  return snap.docs.map((d) => {
    const profile = { id: d.id, ...d.data() } as ProfessionalProfile
    return { ...profile, trustScore: calculateTrustScore(profile) }
  })
}
