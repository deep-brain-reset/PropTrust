#!/usr/bin/env node
/**
 * Controlled Super Admin Bootstrap Script for PropTrust (Martín).
 *
 * Usage (with Firebase Emulator or Martín's production service account):
 *   node scripts/bootstrap-super-admin.mjs --email martin@tu-dominio.com
 *
 * Security guarantees:
 * - Never callable from the public registration form.
 * - Sets Firebase Auth Custom Claim `{ role: 'SUPER_ADMIN' }` + `emailVerified: true` (if emulator/requested).
 * - Syncs Firestore `users/{uid}.role = 'SUPER_ADMIN'`.
 * - Writes an immutable record in `auditLogs`.
 */
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const args = process.argv.slice(2)
const emailIdx = args.indexOf('--email')
const email = emailIdx >= 0 ? args[emailIdx + 1] : process.env.SUPER_ADMIN_EMAIL

if (!email || !email.includes('@')) {
  console.error('Uso: node scripts/bootstrap-super-admin.mjs --email <email-de-martin>')
  process.exit(1)
}

const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'demo-proptrust'
initializeApp({ projectId })

async function main() {
  const auth = getAuth()
  const db = getFirestore()

  const user = await auth.getUserByEmail(email)
  await auth.setCustomUserClaims(user.uid, { role: 'SUPER_ADMIN' })
  if (!user.emailVerified && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    await auth.updateUser(user.uid, { emailVerified: true })
  }

  const now = new Date().toISOString()
  await db.collection('users').doc(user.uid).set(
    {
      id: user.uid,
      email: user.email || email,
      displayName: user.displayName || 'Martín (Super Admin)',
      role: 'SUPER_ADMIN',
      onboardingCompleted: true,
      updatedAt: now,
    },
    { merge: true },
  )

  await db.collection('auditLogs').add({
    actorId: 'cli:bootstrap-super-admin',
    action: 'admin.bootstrap_super_admin',
    targetType: 'users',
    targetId: user.uid,
    metadata: { email, projectId },
    createdAt: now,
  })

  console.log(`OK: SUPER_ADMIN asignado a ${email} (uid=${user.uid}) en proyecto ${projectId}.`)
}

main().catch((err) => {
  console.error('Error en bootstrap:', err.message || err)
  process.exit(1)
})
