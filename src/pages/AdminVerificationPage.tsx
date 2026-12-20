import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BadgeCheck, Check, ExternalLink, FileText, Loader2, MapPin, ShieldAlert, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import { listPendingProfessionalVerifications, reviewProfessionalVerification } from '../services/admin'
import { getVerificationDocumentUrl, getVerificationDossier } from '../services/professionals'
import type { ProfessionalProfile, ProfessionalVerificationDossier } from '../types/domain'

const demoPending: ProfessionalProfile[] = [
  {
    id: 'demo-pending',
    userId: 'demo-pending',
    displayName: 'Inmobiliaria Demo Pendiente',
    professionalType: 'AGENCY',
    bio: 'Solicitud ficticia para validar el flujo administrativo.',
    city: 'CABA',
    neighborhoods: ['Palermo'],
    licenseNumber: 'DEMO-PENDING',
    licenseJurisdiction: 'CUCICBA (CABA)',
    verificationStatus: 'pending',
    verifiedTransactions: 0,
    reviewCount: 0,
    ratingAverage: null,
    responseRate: null,
    averageResponseMinutes: null,
    trustScore: null,
  },
]

export function AdminVerificationPage() {
  const { user, profile, firebaseConfigured } = useAuth()
  const [rows, setRows] = useState<ProfessionalProfile[]>(firebaseConfigured ? [] : demoPending)
  const [dossiers, setDossiers] = useState<Record<string, ProfessionalVerificationDossier | null>>({})
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(firebaseConfigured)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')

  useEffect(
    () =>
      applySeo({
        title: 'Verificación de matrículas | PropTrust Admin',
        description: 'Revisión administrativa de matrículas CUCICBA y documentación privada.',
        canonicalPath: '/admin/verificaciones',
        noIndex: true,
      }),
    [],
  )

  const allowed = useMemo(
    () => !firebaseConfigured || profile?.role === 'ADMIN' || profile?.role === 'SUPER_ADMIN',
    [firebaseConfigured, profile],
  )

  useEffect(() => {
    if (!firebaseConfigured || !allowed) return
    listPendingProfessionalVerifications()
      .then(async (list) => {
        setRows(list)
        const entries = await Promise.all(
          list.map(async (p) => [p.id, await getVerificationDossier(p.id).catch(() => null)] as const),
        )
        setDossiers(Object.fromEntries(entries))
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudieron cargar solicitudes.'))
      .finally(() => setLoading(false))
  }, [firebaseConfigured, allowed])

  async function openPrivateDoc(path: string) {
    try {
      const url = await getVerificationDocumentUrl(path)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir el comprobante privado.')
    }
  }

  async function review(id: string, status: 'verified' | 'rejected') {
    if (!firebaseConfigured) {
      setRows((prev) => prev.filter((p) => p.id !== id))
      setMessage(status === 'verified' ? 'Solicitud demo aprobada.' : 'Solicitud demo rechazada.')
      return
    }
    if (!user) return
    setBusy(id)
    setError('')
    setMessage('')
    try {
      await reviewProfessionalVerification(id, user.uid, status, reasons[id])
      setRows((prev) => prev.filter((p) => p.id !== id))
      setMessage(status === 'verified' ? 'Profesional marcado como verificado.' : 'Solicitud rechazada con motivo registrado.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revisar la solicitud.')
    } finally {
      setBusy('')
    }
  }

  if (!allowed) {
    return (
      <div className="page-shell">
        <div className="panel access-panel">
          <ShieldAlert />
          <h1>Acceso administrativo</h1>
          <p>Esta sección requiere rol ADMIN o SUPER_ADMIN.</p>
          <Link className="primary" to="/panel">
            Volver al panel
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="page-shell">
      <div className="page-topbar">
        <Link to="/admin" className="text-link">
          <ArrowLeft size={16} />
          Super Admin
        </Link>
        <span className="eyebrow">ADMIN · MATRÍCULAS</span>
      </div>
      <div className="catalog-head">
        <div>
          <h1>Verificación profesional</h1>
          <p>
            Revisá matrícula, constancia privada y padrón oficial (CUCICBA en CABA) antes de aprobar. PropTrust nunca
            toma una declaración como verificación automática.
          </p>
        </div>
      </div>
      {!firebaseConfigured && (
        <div className="notice warning">
          Modo demo: esta solicitud es ficticia. En producción la aprobación debe ocurrir sólo después de comprobar la
          matrícula en una fuente oficial.
        </div>
      )}
      {error && <div className="notice error">{error}</div>}
      {message && (
        <div className="notice success">
          <BadgeCheck size={17} />
          {message}
        </div>
      )}
      {loading && (
        <div className="catalog-empty">
          <Loader2 className="spin" />
          Cargando solicitudes…
        </div>
      )}

      {!loading && rows.length === 0 && <div className="catalog-empty">No hay verificaciones pendientes.</div>}
      <div className="verification-admin-grid">
        {rows.map((p) => {
          const dossier = dossiers[p.id]
          return (
            <article className="panel admin-verification-card" key={p.id}>
              <div className="verification-card-head">
                <div>
                  <span className="eyebrow">{p.professionalType === 'AGENCY' ? 'INMOBILIARIA' : 'CORREDOR'}</span>
                  <h2>{p.displayName}</h2>
                </div>
                <span className="status-pill">Pendiente</span>
              </div>
              <p className="professional-location">
                <MapPin size={15} />
                {p.city} · {p.neighborhoods.join(', ') || 'Sin zonas declaradas'}
              </p>
              <div className="verification-data">
                <div>
                  <small>Matrícula declarada</small>
                  <strong>{p.licenseNumber || 'No informada'}</strong>
                </div>
                <div>
                  <small>Jurisdicción</small>
                  <strong>{p.licenseJurisdiction || 'No informada'}</strong>
                </div>
              </div>
              <p>{p.bio || 'Sin descripción profesional.'}</p>

              {dossier?.documentPaths?.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <small>
                    <b>Documentos privados adjuntos ({dossier.documentPaths.length}):</b>
                  </small>
                  {dossier.documentPaths.map((path, i) => (
                    <button key={path} type="button" className="ghost compact" onClick={() => openPrivateDoc(path)}>
                      <FileText size={14} /> Ver constancia #{i + 1} <ExternalLink size={13} />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="notice warning">No adjuntó archivo de constancia todavía.</div>
              )}

              <label>
                Motivo (si rechazás)
                <input
                  value={reasons[p.id] || ''}
                  onChange={(e) => setReasons((prev) => ({ ...prev, [p.id]: e.target.value }))}
                  placeholder="Ej. Número no encontrado en padrón CUCICBA"
                />
              </label>

              <div className="proposal-actions">
                <button
                  type="button"
                  className="ghost danger"
                  disabled={busy === p.id}
                  onClick={() => review(p.id, 'rejected')}
                >
                  <X size={16} />
                  Rechazar
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={busy === p.id || !p.licenseNumber || !p.licenseJurisdiction}
                  onClick={() => review(p.id, 'verified')}
                >
                  <Check size={16} />
                  Aprobar verificación
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
