import { useEffect, useState } from 'react'
import {
  Activity,
  BadgeCheck,
  Building2,
  Check,
  CheckCircle2,
  FileCheck2,
  Loader2,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import {
  getAdminOperationalCounts,
  listPendingTransactions,
  listRecentAuditLogs,
  verifyTransactionViaServer,
} from '../services/admin'
import type { AuditLogRecord, VerifiedTransaction } from '../types/domain'

export function SuperAdminPage() {
  const { profile, firebaseConfigured } = useAuth()
  const role = profile?.role || (firebaseConfigured ? 'BUYER' : 'DEMO')
  const allowed = role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'DEMO'

  const [counts, setCounts] = useState({
    pendingVerifications: 0,
    pendingTransactions: 0,
    verifiedProfessionals: 0,
    publishedProperties: 0,
  })
  const [pendingTxs, setPendingTxs] = useState<VerifiedTransaction[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([])
  const [loading, setLoading] = useState(firebaseConfigured)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(
    () =>
      applySeo({
        title: 'Super Admin | PropTrust',
        description: 'Control operativo, verificaciones, auditoría e ingresos.',
        canonicalPath: '/admin',
        noIndex: true,
      }),
    [],
  )

  useEffect(() => {
    if (!firebaseConfigured || !allowed) {
      setLoading(false)
      return
    }
    Promise.all([getAdminOperationalCounts(), listPendingTransactions(), listRecentAuditLogs(20)])
      .then(([c, txs, logs]) => {
        setCounts(c)
        setPendingTxs(txs)
        setAuditLogs(logs)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudieron cargar los datos de administración.'))
      .finally(() => setLoading(false))
  }, [firebaseConfigured, allowed])

  async function reviewTx(id: string, status: 'verified' | 'rejected') {
    setBusy(id)
    setError('')
    setNotice('')
    try {
      await verifyTransactionViaServer(id, status)
      setPendingTxs((prev) => prev.filter((t) => t.id !== id))
      setCounts((prev) => ({ ...prev, pendingTransactions: Math.max(0, prev.pendingTransactions - 1) }))
      setNotice(`Operación ${id} marcada como ${status} y Trust Score recalculado en servidor.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la operación.')
    } finally {
      setBusy('')
    }
  }

  if (!allowed) {
    return (
      <div className="page-shell">
        <div className="panel access-panel">
          <h1>Acceso restringido</h1>
          <p>Este módulo requiere rol ADMIN o SUPER_ADMIN habilitado de forma controlada para Martín.</p>
          <Link className="primary" to="/panel">
            Volver al panel
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="page-shell dashboard-page">
      <div className="page-topbar" style={{ padding: '22px clamp(18px,5vw,70px) 0' }}>
        <Link className="text-link" to="/panel">
          ← Panel
        </Link>
        <span className="eyebrow">SUPER ADMIN · CONTROL OPERATIVO</span>
      </div>

      <main className="dashboard-main">
        {!firebaseConfigured && (
          <div className="notice warning">
            Modo demo: los contadores se alimentarán en tiempo real desde Firebase y el backend al conectar emuladores o
            producción.
          </div>
        )}
        {error && <div className="notice error">{error}</div>}
        {notice && (
          <div className="notice success">
            <CheckCircle2 size={17} />
            {notice}
          </div>
        )}

        <div className="section-head compact-head">
          <div>
            <span className="eyebrow">CONTROL DE MARTÍN</span>
            <h1>Operaciones, confianza e ingresos</h1>
            <p>Supervisión de matrículas, operaciones verificadas, cobros en ARS y registro de auditoría.</p>
          </div>
          <Link className="primary" to="/admin/ingresos">
            <TrendingUp size={17} />
            Panel de Ingresos y ARCA
          </Link>
        </div>

        {loading ? (
          <div className="catalog-empty">
            <Loader2 className="spin" /> Cargando tablero…
          </div>
        ) : (
          <>
            <div className="dashboard-grid">
              <article className="panel dashboard-card">
                <BadgeCheck />
                <div>
                  <strong>{counts.pendingVerifications}</strong>
                  <span>Verificaciones pendientes</span>
                </div>
                <Link to="/admin/verificaciones">Revisar matrículas →</Link>
              </article>
              <article className="panel dashboard-card">
                <FileCheck2 />
                <div>
                  <strong>{counts.pendingTransactions}</strong>
                  <span>Operaciones por verificar</span>
                </div>
                <span className="muted-text">Recalcula Trust Score en servidor</span>
              </article>
              <article className="panel dashboard-card">
                <Building2 />
                <div>
                  <strong>{counts.verifiedProfessionals}</strong>
                  <span>Profesionales verificados</span>
                </div>
                <Link to="/profesionales">Ver directorio →</Link>
              </article>
              <article className="panel dashboard-card">
                <Activity />
                <div>
                  <strong>{counts.publishedProperties}</strong>
                  <span>Propiedades publicadas</span>
                </div>
                <Link to="/admin/ingresos">Ver MRR y cobros →</Link>
              </article>
            </div>

            {pendingTxs.length > 0 && (
              <section className="panel form-panel" style={{ marginTop: 18 }}>
                <span className="eyebrow">EVIDENCIA TRANSACCIONAL PENDIENTE</span>
                <h2>Operaciones cerradas reportadas ({pendingTxs.length})</h2>
                <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                  {pendingTxs.map((tx) => (
                    <div
                      key={tx.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                        padding: 12,
                        borderBottom: '1px solid #edf1f4',
                      }}
                    >
                      <div>
                        <b>{tx.operation.toUpperCase()}</b> · Propiedad <code>{tx.propertyId}</code> · Fecha {tx.closedAt}
                        <div className="muted-text">
                          Profesional: {tx.professionalId} · Cliente: {tx.clientId}
                          {tx.evidenceNote ? ` · Nota: ${tx.evidenceNote}` : ''}
                        </div>
                      </div>
                      <div className="header-actions">
                        <button
                          type="button"
                          className="ghost"
                          disabled={busy === tx.id}
                          onClick={() => reviewTx(tx.id!, 'rejected')}
                        >
                          <X size={15} /> Rechazar
                        </button>
                        <button
                          type="button"
                          className="primary"
                          disabled={busy === tx.id}
                          onClick={() => reviewTx(tx.id!, 'verified')}
                        >
                          <Check size={15} /> Verificar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="panel form-panel" style={{ marginTop: 18 }}>
              <span className="eyebrow">AUDITORÍA INMUTABLE (SOLO SERVIDOR)</span>
              <h2>Últimos eventos ({auditLogs.length})</h2>
              {auditLogs.length === 0 ? (
                <p className="muted-text">Todavía no hay eventos en el registro de auditoría.</p>
              ) : (
                <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                        fontSize: 13,
                        padding: 8,
                        borderBottom: '1px solid #edf1f4',
                      }}
                    >
                      <span>
                        <b>{log.action}</b> · {log.targetType}/{log.targetId} (actor: <code>{log.actorId}</code>)
                      </span>
                      <span className="muted-text">{log.createdAt}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel dashboard-section" style={{ marginTop: 18 }}>
              <div>
                <span className="eyebrow">PRINCIPIO</span>
                <h2>La plataforma no auto-certifica evidencia</h2>
                <p>
                  Verificaciones profesionales, operaciones verificadas, Property Score, Trust Score y planes pagos solo
                  pueden escalar mediante controles administrativos o webhooks firmados en servidor.
                </p>
              </div>
              <ShieldCheck size={36} />
            </section>
          </>
        )}
      </main>
    </div>
  )
}
