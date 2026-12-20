import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import {
  downloadAdminInvoicesCsv,
  fetchAdminRevenue,
  refundPaymentAdmin,
  runAdminReconciliation,
  type AdminRevenueReport,
} from '../services/billing'

export function AdminRevenuePage() {
  const { profile, firebaseConfigured } = useAuth()
  const [report, setReport] = useState<AdminRevenueReport | null>(null)
  const [loading, setLoading] = useState(firebaseConfigured)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(
    () =>
      applySeo({
        title: 'Panel de Ingresos y Cobros | PropTrust Admin',
        description: 'Control de MRR, suscripciones, conciliación Mercado Pago y facturación ARCA para Martín.',
        canonicalPath: '/admin/ingresos',
        noIndex: true,
      }),
    [],
  )

  const allowed = !firebaseConfigured || profile?.role === 'ADMIN' || profile?.role === 'SUPER_ADMIN'

  const load = useCallback(async () => {
    if (!firebaseConfigured || !allowed) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      setReport(await fetchAdminRevenue())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el reporte de ingresos.')
    } finally {
      setLoading(false)
    }
  }, [firebaseConfigured, allowed])

  useEffect(() => {
    load()
  }, [load])

  async function reconcile() {
    setBusy('reconcile')
    setError('')
    setNotice('')
    try {
      const res = await runAdminReconciliation()
      setNotice(
        `Conciliación completa: ${res.checked} suscripciones verificadas, ${res.updated} actualizadas, ${res.foundersExpired} cupos fundadores vencidos sin cobro automático.`,
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error ejecutando conciliación.')
    } finally {
      setBusy('')
    }
  }

  async function exportCsv() {
    setBusy('csv')
    setError('')
    try {
      const csv = await downloadAdminInvoicesCsv()
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `proptrust-facturacion-arca-${new Date().toISOString().slice(0, 10)}.csv`
      a.click()
      URL.revokeObjectURL(url)
      setNotice('CSV de facturación descargado para emitir comprobantes en ARCA.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo exportar CSV.')
    } finally {
      setBusy('')
    }
  }

  async function refund(paymentId: string) {
    setBusy(paymentId)
    setError('')
    setNotice('')
    try {
      const res = await refundPaymentAdmin(paymentId, 'Reembolso ejecutado desde panel admin')
      setNotice(`Pago ${res.paymentId} reembolsado (ARS $${res.refundedAmountArs.toLocaleString('es-AR')}).`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar el reembolso.')
    } finally {
      setBusy('')
    }
  }

  if (!allowed) {
    return (
      <div className="page-shell">
        <div className="panel access-panel">
          <ShieldAlert />
          <h1>Acceso restringido</h1>
          <p>El panel financiero es exclusivo para el titular administrador (Martín).</p>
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
        <span className="eyebrow">INGRESOS Y FACTURACIÓN (TITULAR: MARTÍN)</span>
      </div>

      <div className="catalog-head">
        <div>
          <h1>Panel de ingresos PropTrust</h1>
          <p>
            Beneficiario 100%: <b>{report?.beneficiaryLegalName || 'Martín (Titular PropTrust)'}</b> · Modo:{' '}
            <b>{report?.providerMode || 'sandbox'}</b>
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="ghost" disabled={busy === 'reconcile'} onClick={reconcile}>
            {busy === 'reconcile' ? <Loader2 className="spin" size={16} /> : <RefreshCw size={16} />}
            Conciliar Mercado Pago
          </button>
          <button type="button" className="primary" disabled={busy === 'csv'} onClick={exportCsv}>
            {busy === 'csv' ? <Loader2 className="spin" size={16} /> : <Download size={16} />}
            Exportar CSV ARCA
          </button>
        </div>
      </div>

      {error && <div className="notice error">{error}</div>}
      {notice && (
        <div className="notice success">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="catalog-empty">
          <Loader2 className="spin" /> Cargando métricas financieras…
        </div>
      ) : (
        <>
          <div className="dashboard-grid">
            <article className="panel dashboard-card">
              <TrendingUp />
              <div>
                <strong>ARS ${(report?.mrrArs ?? 0).toLocaleString('es-AR')}</strong>
                <span>MRR activo</span>
              </div>
              <span className="muted-text">{report?.activeSubscriptionsCount ?? 0} suscripciones activas</span>
            </article>
            <article className="panel dashboard-card">
              <CreditCard />
              <div>
                <strong>ARS ${(report?.grossCollectedArs ?? 0).toLocaleString('es-AR')}</strong>
                <span>Cobrado bruto</span>
              </div>
              <span className="muted-text">
                Comisión MP est.: ARS ${(report?.estimatedMpFeesArs ?? 0).toLocaleString('es-AR')}
              </span>
            </article>
            <article className="panel dashboard-card">
              <CheckCircle2 />
              <div>
                <strong>ARS ${(report?.estimatedNetBeforeTaxesArs ?? 0).toLocaleString('es-AR')}</strong>
                <span>Neto est. para Martín</span>
              </div>
              <span className="muted-text">Antes de Monotributo/IIBB/Ganancias</span>
            </article>
            <article className="panel dashboard-card">
              <ShieldAlert />
              <div>
                <strong>
                  {report?.founders.usedSlots ?? 0}/{report?.founders.maxSlots ?? 50}
                </strong>
                <span>Cupos Fundadores</span>
              </div>
              <span className="muted-text">
                {report?.pendingArcaInvoicesCount ?? 0} facturas pendientes ARCA
              </span>
            </article>
          </div>

          <section className="panel form-panel" style={{ marginTop: 18 }}>
            <span className="eyebrow">PAGOS RECIBIDOS Y REEMBOLSOS</span>
            <h2>Libro de pagos ({report?.payments.length ?? 0})</h2>
            {!report?.payments.length ? (
              <p className="muted-text">Todavía no se registraron pagos.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                {report.payments.map((pay) => (
                  <div
                    key={pay.id}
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
                      <b>{pay.planId || pay.addonId || 'Pago'}</b> · ARS ${pay.amountArs.toLocaleString('es-AR')} (Neto
                      est.: ARS ${pay.estimatedNetArs.toLocaleString('es-AR')})
                      <div className="muted-text">
                        {pay.payerEmail || pay.userId} · MP {pay.mpPaymentId} · Estado: <b>{pay.status}</b>
                      </div>
                    </div>
                    {pay.status === 'approved' && (
                      <button
                        type="button"
                        className="ghost"
                        disabled={busy === pay.id}
                        onClick={() => refund(pay.id)}
                      >
                        {busy === pay.id ? <Loader2 className="spin" size={15} /> : <RotateCcw size={15} />}
                        Reembolsar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
