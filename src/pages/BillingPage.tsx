import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  FileText,
  FlaskConical,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import {
  billingPlans,
  cancelSubscription,
  fetchMyBilling,
  simulateSandboxBillingEvent,
  startPlanSubscription,
  submitArrepentimiento,
  type UserBillingDashboard,
} from '../services/billing'
import type { BillingPlanId } from '../types/domain'

const STATUS_LABELS: Record<string, string> = {
  none: 'Sin suscripción paga',
  pending: 'Pendiente de confirmación webhook',
  authorized: 'Activa',
  past_due: 'Pago fallido / en revisión',
  paused: 'Pausada',
  cancelled: 'Cancelada',
  refunded: 'Reembolsada',
  founder_active: 'Fundador activo (90 días sin cargo)',
  founder_expired: 'Período Fundador finalizado (sin débito automático)',
}

export function BillingPage() {
  const { user, profile, firebaseConfigured, refreshProfile } = useAuth()
  const [searchParams] = useSearchParams()
  const [data, setData] = useState<UserBillingDashboard | null>(null)
  const [loading, setLoading] = useState(firebaseConfigured)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [cancelReason, setCancelReason] = useState('')

  useEffect(
    () =>
      applySeo({
        title: 'Mi plan y facturación | PropTrust',
        description: 'Gestión de suscripción en ARS, comprobantes, baja y arrepentimiento.',
        canonicalPath: '/mi-plan',
        noIndex: true,
      }),
    [],
  )

  const load = useCallback(async () => {
    if (!firebaseConfigured || !user) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await fetchMyBilling()
      setData(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar tu estado de facturación.')
    } finally {
      setLoading(false)
    }
  }, [firebaseConfigured, user])

  useEffect(() => {
    load()
  }, [load])

  const returnedFromCheckout = searchParams.get('returned') === '1' || Boolean(searchParams.get('sub'))

  async function handleStartPlan(planId: Exclude<BillingPlanId, 'owner_free'>) {
    setBusy(planId)
    setError('')
    setNotice('')
    try {
      const sub = await startPlanSubscription(planId)
      setNotice(
        `Suscripción ${sub.id} iniciada (ARS $${sub.amountArs.toLocaleString('es-AR')}/mes). Estado actual: pendiente hasta recibir el webhook firmado de Mercado Pago.`,
      )
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error iniciando suscripción.')
    } finally {
      setBusy('')
    }
  }

  async function handleSandbox(
    subscriptionId: string,
    outcome: 'approved' | 'rejected' | 'cancelled' | 'refunded' | 'duplicate' | 'invalid_signature',
  ) {
    setBusy(`${subscriptionId}:${outcome}`)
    setError('')
    setNotice('')
    try {
      const result = await simulateSandboxBillingEvent(subscriptionId, outcome)
      await refreshProfile()
      await load()
      setNotice(`Sandbox (${outcome}): ${JSON.stringify(result)}`)
    } catch (err) {
      // invalid_signature intentionally returns HTTP 401
      if (outcome === 'invalid_signature') {
        setNotice(`Seguridad verificada: el backend rechazó el webhook con firma inválida (${err instanceof Error ? err.message : '401'}).`)
      } else {
        setError(err instanceof Error ? err.message : 'Error en simulación sandbox.')
      }
    } finally {
      setBusy('')
    }
  }

  async function handleCancel(subscriptionId: string, mode: 'baja' | 'arrepentimiento') {
    setBusy(`${subscriptionId}:${mode}`)
    setError('')
    setNotice('')
    try {
      const res =
        mode === 'arrepentimiento'
          ? await submitArrepentimiento(subscriptionId, cancelReason || 'Arrepentimiento dentro de 10 días (Ley 24.240)')
          : await cancelSubscription(subscriptionId, cancelReason || 'Solicitud de baja voluntaria')
      await refreshProfile()
      await load()
      setNotice(`Solicitud procesada. Tu código de comprobante es: ${res.code}`)
      setCancelReason('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la baja.')
    } finally {
      setBusy('')
    }
  }

  const activePlanInfo = billingPlans.find((p) => p.id === (data?.plan || profile?.plan || 'owner_free'))
  const latestSub = data?.subscriptions?.[0]

  return (
    <div className="page-shell">
      <div className="page-topbar">
        <Link to="/panel" className="text-link">
          <ArrowLeft size={16} />
          Panel
        </Link>
        <span className="eyebrow">MI PLAN Y FACTURACIÓN</span>
      </div>

      <div className="catalog-head">
        <div>
          <h1>Suscripción y comprobantes</h1>
          <p>
            Cobros operados vía Mercado Pago a nombre exclusivo del titular de PropTrust (Martín). Nunca se habilita un
            plan solo por una redirección de navegador.
          </p>
        </div>
        <Link className="ghost" to="/planes">
          Comparar planes
        </Link>
      </div>

      {!firebaseConfigured && (
        <div className="notice warning">Modo demo local: conectá emuladores Firebase y el backend API para probar suscripciones reales en sandbox.</div>
      )}
      {returnedFromCheckout && (
        <div className="notice">
          Volviste del flujo de checkout. Tu plan permanecerá pendiente hasta que el servidor reciba y valide la firma
          HMAC-SHA256 del webhook de Mercado Pago.
        </div>
      )}
      {error && <div className="notice error">{error}</div>}
      {notice && (
        <div className="notice success" role="status" aria-live="polite">
          <CheckCircle2 size={17} />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="catalog-empty">
          <Loader2 className="spin" /> Cargando tu facturación…
        </div>
      ) : (
        <>
          <div className="dashboard-grid">
            <article className="panel dashboard-card">
              <ShieldCheck />
              <div>
                <strong>{activePlanInfo?.name || 'Dueño'}</strong>
                <span>Plan vigente</span>
              </div>
              <span className="muted-text">{STATUS_LABELS[data?.subscriptionStatus || 'none']}</span>
            </article>
            <article className="panel dashboard-card">
              <CreditCard />
              <div>
                <strong>{data?.subscriptions.length ?? 0}</strong>
                <span>Suscripciones registradas</span>
              </div>
              <span className="muted-text">Modo: {data?.providerMode || 'sandbox'}</span>
            </article>
            <article className="panel dashboard-card">
              <FileText />
              <div>
                <strong>{data?.invoices.length ?? 0}</strong>
                <span>Comprobantes / Facturas</span>
              </div>
              <span className="muted-text">Facturación ARS a cargo de Martín</span>
            </article>
            <article className="panel dashboard-card">
              <AlertTriangle />
              <div>
                <strong>{data?.founder ? `#${data.founder.cohortNumber}/50` : 'No'}</strong>
                <span>Programa Fundadores</span>
              </div>
              <span className="muted-text">
                {data?.founder ? 'Sin débito automático' : 'Disponible para agentes/inmobiliarias'}
              </span>
            </article>
          </div>

          {(profile?.role === 'AGENT' || profile?.role === 'AGENCY' || profile?.role === 'ADMIN' || profile?.role === 'SUPER_ADMIN') && (
            <section className="panel form-panel" style={{ marginTop: 18 }}>
              <span className="eyebrow">ACTIVAR O CAMBIAR PLAN</span>
              <h2>Suscripciones mensuales en ARS (Mercado Pago)</h2>
              <div className="header-actions" style={{ flexWrap: 'wrap', marginTop: 14 }}>
                {billingPlans
                  .filter((p) => p.recurring)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="primary"
                      disabled={busy === p.id}
                      onClick={() => handleStartPlan(p.id as Exclude<BillingPlanId, 'owner_free'>)}
                    >
                      {busy === p.id ? <Loader2 className="spin" size={16} /> : <CreditCard size={16} />}
                      {p.name} · {p.monthlyPriceLabel}
                    </button>
                  ))}
              </div>
            </section>
          )}

          {latestSub && data?.providerMode !== 'live' && (
            <section className="panel form-panel" style={{ marginTop: 18, borderColor: '#0e8d82' }}>
              <div className="panel-title" style={{ marginBottom: 12 }}>
                <div className="icon-box">
                  <FlaskConical size={20} />
                </div>
                <div>
                  <span className="eyebrow">SIMULADOR SANDBOX (DESHABILITADO EN PRODUCCIÓN)</span>
                  <h2>Probar webhooks reales firmados sin cobros reales</h2>
                  <p>
                    Suscripción objetivo: <code>{latestSub.id}</code> ({latestSub.planId} · estado:{' '}
                    <b>{latestSub.status}</b>)
                  </p>
                </div>
              </div>
              <div className="header-actions" style={{ flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="primary"
                  disabled={Boolean(busy)}
                  onClick={() => handleSandbox(latestSub.id, 'approved')}
                >
                  Simular pago aprobado
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={Boolean(busy)}
                  onClick={() => handleSandbox(latestSub.id, 'rejected')}
                >
                  Simular pago rechazado
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={Boolean(busy)}
                  onClick={() => handleSandbox(latestSub.id, 'duplicate')}
                >
                  Simular webhook duplicado
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={Boolean(busy)}
                  onClick={() => handleSandbox(latestSub.id, 'invalid_signature')}
                >
                  Probar firma inválida (401)
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={Boolean(busy)}
                  onClick={() => handleSandbox(latestSub.id, 'cancelled')}
                >
                  Simular cancelación
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={Boolean(busy)}
                  onClick={() => handleSandbox(latestSub.id, 'refunded')}
                >
                  Simular reembolso
                </button>
              </div>
            </section>
          )}

          {data && data.subscriptions.length > 0 && (
            <section className="panel form-panel" style={{ marginTop: 18 }}>
              <span className="eyebrow">HISTORIAL DE SUSCRIPCIONES Y BAJA (LEY 24.240)</span>
              <h2>Tus suscripciones</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 12 }}>
                {data.subscriptions.map((sub) => (
                  <article className="panel" key={sub.id} style={{ padding: 18 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                      <div>
                        <b>{sub.planId}</b> · ARS ${sub.amountArs.toLocaleString('es-AR')}/mes
                        <div className="muted-text">
                          ID: {sub.id} · MP: {sub.mpPreapprovalId}
                          {sub.cancellationCode ? ` · Código baja: ${sub.cancellationCode}` : ''}
                        </div>
                      </div>
                      <span className="status-pill">{STATUS_LABELS[sub.status] || sub.status}</span>
                    </div>
                    {(sub.status === 'authorized' || sub.status === 'pending' || sub.status === 'past_due') && (
                      <div style={{ marginTop: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                        <input
                          style={{ maxWidth: 280 }}
                          placeholder="Motivo opcional"
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                        />
                        <button
                          type="button"
                          className="ghost"
                          disabled={Boolean(busy)}
                          onClick={() => handleCancel(sub.id, 'baja')}
                        >
                          <XCircle size={15} /> Botón de Baja
                        </button>
                        <button
                          type="button"
                          className="ghost"
                          disabled={Boolean(busy)}
                          onClick={() => handleCancel(sub.id, 'arrepentimiento')}
                        >
                          Arrepentimiento (10 días)
                        </button>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {data && data.payments.length > 0 && (
            <section className="panel form-panel" style={{ marginTop: 18 }}>
              <span className="eyebrow">MOVIMIENTOS</span>
              <h2>Pagos y comprobantes</h2>
              <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                {data.payments.map((pay) => (
                  <div
                    key={pay.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 10,
                      padding: 12,
                      borderBottom: '1px solid #edf1f4',
                    }}
                  >
                    <div>
                      <b>{pay.planId || pay.addonId || 'Servicio PropTrust'}</b> · ARS $
                      {pay.amountArs.toLocaleString('es-AR')}
                      <div className="muted-text">
                        MP ID: {pay.mpPaymentId} · {new Date(pay.createdAt).toLocaleString('es-AR')}
                      </div>
                    </div>
                    <span className="status-pill">{pay.status}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}
