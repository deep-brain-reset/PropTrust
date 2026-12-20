import { collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { FavoriteRecord } from '../types/domain'

export async function listUserFavorites(userId: string): Promise<FavoriteRecord[]> {
  if (!db) return []
  const q = query(collection(db, 'favorites'), where('userId', '==', userId), limit(50))
  const snap = await getDocs(q)
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as FavoriteRecord[]
}

export async function addFavorite(userId: string, propertyId: string) {
  if (!db) throw new Error('Firebase no está configurado.')
  const favId = `${userId}_${propertyId}`
  await setDoc(doc(db, 'favorites', favId), {
    userId,
    propertyId,
    createdAt: serverTimestamp(),
  })
  return favId
}

export async function removeFavorite(userId: string, propertyId: string) {
  if (!db) throw new Error('Firebase no está configurado.')
  const favId = `${userId}_${propertyId}`
  await deleteDoc(doc(db, 'favorites', favId))
}
