import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db, firebaseConfigured, googleProvider } from '../lib/firebase'
import type { UserProfile, UserRole } from '../types/domain'

export type SelfAssignableRole = Extract<UserRole, 'BUYER' | 'OWNER' | 'AGENT' | 'AGENCY'>

const SELF_ASSIGNABLE_ROLES: SelfAssignableRole[] = ['BUYER', 'OWNER', 'AGENT', 'AGENCY']
export const PRIVACY_VERSION = '2026-12-v1'

type AuthContextValue = {
  user: User | null
  profile: UserProfile | null
  loading: boolean
  firebaseConfigured: boolean
  signInEmail: (email: string, password: string) => Promise<void>
  signInGoogle: () => Promise<void>
  registerEmail: (
    email: string,
    password: string,
    displayName: string,
    role: SelfAssignableRole,
    acceptedLegal?: boolean,
  ) => Promise<void>
  selectRole: (role: SelfAssignableRole) => Promise<void>
  sendPasswordReset: (email: string) => Promise<void>
  resendVerificationEmail: () => Promise<void>
  refreshProfile: () => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

async function ensureProfile(user: User): Promise<UserProfile | null> {
  if (!db) return null
  const ref = doc(db, 'users', user.uid)
  const snap = await getDoc(ref)
  if (snap.exists()) return { id: snap.id, ...snap.data() } as UserProfile

  const payload: Record<string, unknown> = {
    id: user.uid,
    email: user.email ?? '',
    displayName: (user.displayName ?? user.email?.split('@')[0] ?? 'Usuario').slice(0, 120),
    role: 'BUYER',
    onboardingCompleted: false,
    plan: 'owner_free',
    subscriptionStatus: 'none',
    founderStatus: 'none',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
  if (user.photoURL) payload.photoURL = user.photoURL
  await setDoc(ref, payload)

  return {
    id: user.uid,
    email: String(payload.email),
    displayName: String(payload.displayName),
    role: 'BUYER',
    photoURL: user.photoURL ?? undefined,
    onboardingCompleted: false,
    plan: 'owner_free',
    subscriptionStatus: 'none',
    founderStatus: 'none',
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(firebaseConfigured)

  useEffect(() => {
    if (!auth) {
      setLoading(false)
      return
    }
    return onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser)
      try {
        setProfile(nextUser ? await ensureProfile(nextUser) : null)
      } catch {
        setProfile(null)
      }
      setLoading(false)
    })
  }, [])

  const refreshProfile = useCallback(async () => {
    if (!user || !db) return
    const snap = await getDoc(doc(db, 'users', user.uid))
    if (snap.exists()) {
      setProfile({ id: snap.id, ...snap.data() } as UserProfile)
    }
  }, [user])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      loading,
      firebaseConfigured,
      signInEmail: async (email, password) => {
        if (!auth) throw new Error('Firebase no está configurado todavía.')
        await signInWithEmailAndPassword(auth, email, password)
      },
      signInGoogle: async () => {
        if (!auth || !googleProvider) throw new Error('Firebase no está configurado todavía.')
        await signInWithPopup(auth, googleProvider)
      },
      registerEmail: async (email, password, displayName, role, acceptedLegal = true) => {
        if (!auth || !db) throw new Error('Firebase no está configurado todavía.')
        if (!SELF_ASSIGNABLE_ROLES.includes(role)) throw new Error('Rol no permitido.')
        if (!acceptedLegal) throw new Error('Debés aceptar los Términos y la Política de Privacidad.')

        const credential = await createUserWithEmailAndPassword(auth, email, password)
        await updateProfile(credential.user, { displayName })

        const docPayload: Record<string, unknown> = {
          id: credential.user.uid,
          email,
          displayName,
          role,
          onboardingCompleted: true,
          acceptedTermsAt: serverTimestamp(),
          acceptedPrivacyAt: serverTimestamp(),
          privacyVersion: PRIVACY_VERSION,
          plan: 'owner_free',
          subscriptionStatus: 'none',
          founderStatus: 'none',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
        if (credential.user.photoURL) docPayload.photoURL = credential.user.photoURL

        await setDoc(doc(db, 'users', credential.user.uid), docPayload)
        sendEmailVerification(credential.user).catch(() => {
          // Optional in local emulator without SMTP
        })

        setProfile({
          id: credential.user.uid,
          email,
          displayName,
          role,
          photoURL: credential.user.photoURL ?? undefined,
          onboardingCompleted: true,
          privacyVersion: PRIVACY_VERSION,
          plan: 'owner_free',
          subscriptionStatus: 'none',
          founderStatus: 'none',
        })
      },
      selectRole: async (role) => {
        if (!user || !db) throw new Error('Necesitás iniciar sesión primero.')
        if (!SELF_ASSIGNABLE_ROLES.includes(role)) throw new Error('Rol no permitido.')
        await setDoc(
          doc(db, 'users', user.uid),
          {
            role,
            onboardingCompleted: true,
            acceptedTermsAt: serverTimestamp(),
            acceptedPrivacyAt: serverTimestamp(),
            privacyVersion: PRIVACY_VERSION,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        )
        setProfile((prev) => (prev ? { ...prev, role, onboardingCompleted: true } : prev))
      },
      sendPasswordReset: async (email) => {
        if (!auth) throw new Error('Firebase no está configurado todavía.')
        if (!email.trim()) throw new Error('Ingresá tu email para enviar el enlace de recuperación.')
        await sendPasswordResetEmail(auth, email.trim())
      },
      resendVerificationEmail: async () => {
        if (!auth?.currentUser) throw new Error('Necesitás iniciar sesión primero.')
        await sendEmailVerification(auth.currentUser)
      },
      refreshProfile,
      logout: async () => {
        if (auth) await signOut(auth)
      },
    }),
    [user, profile, loading, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return value
}
