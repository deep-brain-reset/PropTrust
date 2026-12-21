import {
  addDoc,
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
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage'
import { db, storage } from '../lib/firebase'
import { slugifyNeighborhood } from '../lib/neighborhoods'
import type { PropertyPrivateRecord, PropertyRecord, PropertyStatus } from '../types/domain'

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif'])

export interface CreatePropertyPrivateInput {
  exactAddress?: string
  floorUnit?: string
  ownerPhone?: string
  ownerEmail?: string
  privateNotes?: string
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined))
}

export async function createProperty(input: PropertyRecord) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const publicPayload = stripUndefined({
    ownerId: input.ownerId,
    agencyId: input.agencyId ?? null,
    title: input.title.trim(),
    description: input.description.trim(),
    operation: input.operation,
    status: input.status === 'published' ? 'published' : 'draft',
    currency: input.currency,
    price: input.price,
    neighborhood: input.neighborhood.trim(),
    neighborhoodSlug: slugifyNeighborhood(input.neighborhood.trim()),
    city: input.city.trim(),
    publicZoneLabel: input.publicZoneLabel?.trim() || `${input.neighborhood.trim()}, ${input.city.trim()}`,
    rooms: Math.round(input.rooms),
    bedrooms: Math.round(input.bedrooms),
    bathrooms: Math.round(input.bathrooms),
    areaM2: input.areaM2,
    expenses: input.expenses != null && Number.isFinite(input.expenses) ? input.expenses : null,
    propertyType: input.propertyType,
    amenities: input.amenities.slice(0, 30),
    acceptsAgencyProposals: Boolean(input.acceptsAgencyProposals),
    imageUrls: (input.imageUrls || []).slice(0, 20),
    propertyScore: null,
    propertyScoreVersion: null,
    verified: false,
    featured: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  const ref = await addDoc(collection(db, 'properties'), publicPayload)
  return ref.id
}

export async function createPropertyPrivate(
  propertyId: string,
  ownerId: string,
  privateInput: CreatePropertyPrivateInput,
  agencyId?: string | null,
) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const ref = doc(db, 'propertyPrivate', propertyId)
  await setDoc(
    ref,
    stripUndefined({
      propertyId,
      ownerId,
      agencyId: agencyId ?? null,
      exactAddress: privateInput.exactAddress?.trim() ?? '',
      floorUnit: privateInput.floorUnit?.trim() ?? '',
      ownerPhone: privateInput.ownerPhone?.trim() ?? '',
      ownerEmail: privateInput.ownerEmail?.trim() || null,
      privateNotes: privateInput.privateNotes?.trim() ?? '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  )
}

export async function savePropertyPrivate(
  propertyId: string,
  ownerId: string,
  privateInput: CreatePropertyPrivateInput,
  agencyId?: string | null,
) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const ref = doc(db, 'propertyPrivate', propertyId)
  try {
    await updateDoc(
      ref,
      stripUndefined({
        exactAddress: privateInput.exactAddress?.trim() ?? '',
        floorUnit: privateInput.floorUnit?.trim() ?? '',
        ownerPhone: privateInput.ownerPhone?.trim() ?? '',
        ownerEmail: privateInput.ownerEmail?.trim() || null,
        privateNotes: privateInput.privateNotes?.trim() ?? '',
        updatedAt: serverTimestamp(),
      }),
    )
  } catch {
    await createPropertyPrivate(propertyId, ownerId, privateInput, agencyId)
  }
}

export async function getPropertyPrivate(propertyId: string): Promise<PropertyPrivateRecord | null> {
  if (!db) return null
  const snap = await getDoc(doc(db, 'propertyPrivate', propertyId))
  return snap.exists() ? (snap.data() as PropertyPrivateRecord) : null
}

export async function createPropertyWithImages(
  input: PropertyRecord,
  files: File[] = [],
  privateInput?: CreatePropertyPrivateInput,
) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const id = await createProperty({ ...input, imageUrls: [] })

  // Always save exact address & private notes ONLY in `propertyPrivate/{id}` (never in `properties/{id}`)
  if (
    privateInput &&
    (privateInput.exactAddress || privateInput.floorUnit || privateInput.ownerPhone || privateInput.privateNotes)
  ) {
    await createPropertyPrivate(id, input.ownerId, privateInput, input.agencyId)
  }

  if (!files.length) return id
  if (!storage) throw new Error('Firebase Storage no está configurado.')

  // Draft photos go to private `properties/drafts/...`; published photos go to `properties/public/...`
  const visibilityFolder = input.status === 'published' ? 'public' : 'drafts'
  const urls: string[] = []
  for (const [index, file] of files.slice(0, 20).entries()) {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      throw new Error(`Formato no permitido (${file.name}). Usá JPG, PNG, WebP o AVIF.`)
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error(`La imagen ${file.name} supera 10 MB.`)
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
    const objectRef = storageRef(
      storage,
      `properties/${visibilityFolder}/${input.ownerId}/${id}/${String(index + 1).padStart(2, '0')}-${safeName}`,
    )
    await uploadBytes(objectRef, file, { contentType: file.type })
    urls.push(await getDownloadURL(objectRef))
  }

  await updateDoc(doc(db, 'properties', id), { imageUrls: urls, updatedAt: serverTimestamp() })
  return id
}

export async function getProperty(propertyId: string) {
  if (!db) return null
  const snapshot = await getDoc(doc(db, 'properties', propertyId))
  return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as PropertyRecord) : null
}

export async function listPublishedProperties(max = 24) {
  if (!db) return [] as PropertyRecord[]
  const capped = Math.min(Math.max(1, max), 50)
  const q = query(
    collection(db, 'properties'),
    where('status', '==', 'published'),
    orderBy('createdAt', 'desc'),
    limit(capped),
  )
  const snapshot = await getDocs(q)
  return snapshot.docs.map((snapshotDoc) => ({ id: snapshotDoc.id, ...snapshotDoc.data() })) as PropertyRecord[]
}

export async function listPublishedByNeighborhood(neighborhoodSlug: string, max = 24) {
  if (!db) return [] as PropertyRecord[]
  const capped = Math.min(Math.max(1, max), 50)
  const q = query(
    collection(db, 'properties'),
    where('status', '==', 'published'),
    where('neighborhoodSlug', '==', neighborhoodSlug),
    orderBy('createdAt', 'desc'),
    limit(capped),
  )
  const snapshot = await getDocs(q)
  return snapshot.docs.map((snapshotDoc) => ({ id: snapshotDoc.id, ...snapshotDoc.data() })) as PropertyRecord[]
}

export async function listOwnerProperties(ownerId: string, max = 50) {
  if (!db) return [] as PropertyRecord[]
  const capped = Math.min(Math.max(1, max), 100)
  const q = query(collection(db, 'properties'), where('ownerId', '==', ownerId), limit(capped))
  const snapshot = await getDocs(q)
  return snapshot.docs.map((snapshotDoc) => ({ id: snapshotDoc.id, ...snapshotDoc.data() })) as PropertyRecord[]
}

export async function updateOwnerProperty(
  propertyId: string,
  ownerId: string,
  changes: Partial<
    Pick<
      PropertyRecord,
      'title' | 'description' | 'price' | 'currency' | 'expenses' | 'acceptsAgencyProposals' | 'amenities' | 'publicZoneLabel'
    >
  >,
  privateChanges?: CreatePropertyPrivateInput,
) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const current = await getProperty(propertyId)
  if (!current || current.ownerId !== ownerId) throw new Error('No tenés permiso para editar esta propiedad.')

  const safeChanges = stripUndefined({
    ...changes,
    updatedAt: serverTimestamp(),
  })
  await updateDoc(doc(db, 'properties', propertyId), safeChanges)

  if (privateChanges) {
    await savePropertyPrivate(propertyId, ownerId, privateChanges, current.agencyId)
  }
}

export async function setOwnerPropertyStatus(propertyId: string, ownerId: string, status: PropertyStatus) {
  if (!db) throw new Error('Firebase no está configurado todavía.')
  const current = await getProperty(propertyId)
  if (!current || current.ownerId !== ownerId) throw new Error('No tenés permiso para cambiar esta publicación.')
  const allowed: PropertyStatus[] = ['draft', 'published', 'paused', 'reserved', 'closed']
  if (!allowed.includes(status)) throw new Error('Estado inválido.')
  await updateDoc(doc(db, 'properties', propertyId), { status, updatedAt: serverTimestamp() })
}
