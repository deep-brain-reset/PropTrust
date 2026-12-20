import { getApp, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import type { NextFunction, Request, Response } from 'express'
import type { UserRole } from '../src/types/domain.js'

export function initFirebaseAdmin() {
  if (getApps().length > 0) {
    return getApp()
  }
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || 'demo-proptrust'
  return initializeApp({ projectId })
}

export function getAdminDb() {
  initFirebaseAdmin()
  return getFirestore()
}

export function getAdminAuth() {
  initFirebaseAdmin()
  return getAuth()
}

export interface AuthenticatedUser {
  uid: string
  email: string
  emailVerified: boolean
  role: UserRole
  displayName: string
}

export interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token de autenticación requerido.' })
    return
  }

  const token = header.slice('Bearer '.length).trim()
  if (!token) {
    res.status(401).json({ error: 'Token vacío.' })
    return
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token)
    const db = getAdminDb()
    const userSnap = await db.collection('users').doc(decoded.uid).get()
    const userData = userSnap.exists ? userSnap.data() : null

    const claimRole = typeof decoded.role === 'string' ? (decoded.role as UserRole) : undefined
    const docRole = typeof userData?.role === 'string' ? (userData.role as UserRole) : undefined

    const role: UserRole =
      (claimRole === 'SUPER_ADMIN' || claimRole === 'ADMIN') && decoded.email_verified
        ? claimRole
        : docRole || 'BUYER'

    req.authUser = {
      uid: decoded.uid,
      email: decoded.email || String(userData?.email || ''),
      emailVerified: Boolean(decoded.email_verified),
      role,
      displayName: String(userData?.displayName || decoded.name || decoded.email?.split('@')[0] || 'Usuario'),
    }
    next()
  } catch {
    res.status(401).json({ error: 'Sesión inválida o expirada.' })
  }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const role = req.authUser?.role
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Acceso restringido a administradores.' })
    return
  }
  next()
}

export async function writeAuditLog(params: {
  actorId: string
  action: string
  targetType: string
  targetId: string
  metadata?: Record<string, unknown>
}) {
  const db = getAdminDb()
  await db.collection('auditLogs').add({
    actorId: params.actorId,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    metadata: params.metadata || {},
    createdAt: new Date().toISOString(),
  })
}
