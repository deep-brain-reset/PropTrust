import { getApp, getApps, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectStorageEmulator, getStorage } from 'firebase/storage'

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {}
const useEmulators = env.VITE_USE_FIREBASE_EMULATORS === 'true'

const firebaseConfig = useEmulators
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY || 'demo-proptrust-api-key',
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'demo-proptrust.firebaseapp.com',
      projectId: env.VITE_FIREBASE_PROJECT_ID || 'demo-proptrust',
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'demo-proptrust.appspot.com',
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
      appId: env.VITE_FIREBASE_APP_ID || '1:000000000000:web:demo-proptrust',
    }
  : {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId,
)

export const firebaseEmulatorsActive = useEmulators

const app = firebaseConfigured
  ? (getApps().length ? getApp() : initializeApp(firebaseConfig))
  : null

export const auth = app ? getAuth(app) : null
export const db = app ? getFirestore(app) : null
export const storage = app ? getStorage(app) : null
export const googleProvider = app ? new GoogleAuthProvider() : null

const globalKey = '__proptrustEmulatorsConnected__'
if (useEmulators && app && !(globalThis as Record<string, unknown>)[globalKey]) {
  ;(globalThis as Record<string, unknown>)[globalKey] = true
  const host = import.meta.env.VITE_FIREBASE_EMULATOR_HOST || '127.0.0.1'
  if (auth) connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true })
  if (db) connectFirestoreEmulator(db, host, 8080)
  if (storage) connectStorageEmulator(storage, host, 9199)
}
