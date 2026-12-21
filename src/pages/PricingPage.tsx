import { useEffect, useState } from 'react'
import { ArrowLeft, CheckCircle2, CreditCard, Loader2, ShieldCheck, Sparkles } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import {
  billingAddons,
  billingPlans,
  fetchPublicBillingOverview,
  startAddonCheckout,
  startPlanSubscription,
  type PublicBillingOverview,
} from '../services/billing'
import type { BillingPlanId } from '../types/domain'

export function PricingPage() {
  const { user, profile, firebaseConfigured } = useAuth()
  const navigate = useNavigate()
  const [overview, setOverview] = useState<PublicBillingOverview | null>(null)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(
    () =>
      applySeo({
        title: 'Planes en ARS para dueños e inmobiliarias | PropTrust',
        description:
          'Suscripciones mensuales en ARS para inmobiliarias y corredores (Basic, Pro y Enterprise) con Mercado Pago. Dueños particulares gratis. Programa Fundadores 90 días sin débito automático.',
        canonicalPath: '/planes',
      }),
    [],
  )

  useEffect(() => {
    fetchPublicBillingOverview()
      .then(setOverview)
      .catch(() => {
        // Offline / preview mode fallback uses static ARS catalog
      })
  }, [])

  async function subscribe(planId: Exclude<BillingPlanId, 'owner_free'>) {
    setError('')
    setNotice('')
    if (!firebaseConfigured || !user) {
      navigate('/registro')
      return
    }
    if (profile?.role !== 'AGENT' && profile?.role !== 'AGENCY' && profile?.role !== 'ADMIN' && profile?.role !== 'SUPER_ADMIN') {
      setError('Los planes pagos aplican a corredores e inmobiliarias. Como dueño particular publicás gratis.')
      return
    }
    setBusyId(planId)
    try {
      const sub = await startPlanSubscription(planId)
      setNotice(
        `Suscripción creada en estado pendiente (${sub.id}). El plan se activa únicamente tras la confirmación verificada del webhook de Mercado Pago.`,
      )
      navigate(`/mi-plan?sub=${encodeURIComponent(sub.id)}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la suscripción.')
    } finally {
      setBusyId('')
    }
  }

  async function buyAddon(addonId: 'pack_featured_boost' | 'pack_ai_credits') {
    setError('')
    setNotice('')
    if (!firebaseConfigured || !user) {
      navigate('/ingresar')
      return
    }
    setBusyId(addonId)
    try {
      const order = await startAddonCheckout(addonId)
      setNotice(`Orden Checkout Pro generada (${order.id}) por ARS $${order.amountArs.toLocaleString('es-AR')}.`)
      navigate(`/mi-plan?order=${encodeURIComponent(order.id)}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar Checkout Pro.')
    } finally {
      setBusyId('')
    }
  }

  const modeLabel =
    overview?.mode === 'live'
      ? 'Mercado Pago Producción'
      : overview?.mode === 'sandbox'
        ? 'Mercado Pago Sandbox'
        : 'Entorno Sandbox / Simulación local (sin cobros reales)'

  return (
    <div className="page-shell">
      <div className="page-topbar">
        <Link to="/" className="text-link">
          <ArrowLeft size={16} />
          Inicio
        </Link>
        <span className="eyebrow">PLANES EN ARS</span>
      </div>

      <div className="catalog-head">
        <div>
          <h1>Planes de software en ARS, claros y sin letras chicas</h1>
          <p>
            PropTrust monetiza únicamente software y servicios tecnológicos de marketplace. No procesamos señas,
            alquileres, compraventas ni honorarios inmobiliarios de terceros.
          </p>
        </div>
        <div className="header-actions">
          {user && (
            <Link className="ghost" to="/mi-plan">
              <CreditCard size={16} />
              Mi suscripción
            </Link>
          )}
          <Link className="primary" to="/fundadores">
            <Sparkles size={16} />
            Programa Fundadores ({overview ? `${overview.founders.remainingSlots}/${overview.founders.maxSlots}` : '50 cupos'})
          </Link>
        </div>
      </div>

      <div className="notice warning">
        <b>Modo de cobros:</b> {modeLabel}. Los precios en ARS mostrados son <b>provisionales</b> hasta la aprobación
        comercial final del titular (Martín). Ningún plan se concede por redirección de checkout; toda activación
        requiere validación de servidor y webhook firmado de Mercado Pago.
      </div>
      {error && <div className="notice error">{error}</div>}
      {notice && (
        <div className="notice success">
          <CheckCircle2 size={17} />
          {notice}
        </div>
      )}

      <div className="professionals-grid" style={{ marginTop: 20 }}>
        {billingPlans.map((plan) => (
          <article className="panel professional-card" key={plan.id}>
            <div className="professional-card-top">
              <ShieldCheck />
              <span className="eyebrow">{plan.audience}</span>
            </div>
            <h2>{plan.name}</h2>
            <strong className="detail-price">{plan.monthlyPriceLabel}</strong>
            <div className="detail-description">
              {plan.features.map((feature) => (
                <p key={feature}>
                  <CheckCircle2 size={15} /> {feature}
                </p>
              ))}
            </div>
            {plan.id === 'owner_free' ? (
              <Link className="primary wide" to={user ? '/publicar' : '/registro'}>
                {user ? 'Publicar propiedad gratis' : 'Empezar gratis'}
              </Link>
            ) : (
              <button
                type="button"
                className="primary wide"
                disabled={busyId === plan.id}
                onClick={() => subscribe(plan.id as Exclude<BillingPlanId, 'owner_free'>)}
              >
                {busyId === plan.id ? <Loader2 className="spin" size={16} /> : <CreditCard size={16} />}
                Suscribirme ({plan.monthlyPriceLabel})
              </button>
            )}
          </article>
        ))}
      </div>

      <section className="panel dashboard-section" style={{ marginTop: 24, flexDirection: 'column', alignItems: 'stretch' }}>
        <div>
          <span className="eyebrow">SERVICIOS PUNTUALES · CHECKOUT PRO</span>
          <h2>Packs opcionales sin suscripción recurrente</h2>
          <p>
            Pagos únicos en ARS mediante Mercado Pago Checkout Pro. Nunca alteran el Property Score ni el Trust Score.
          </p>
        </div>
        <div className="professionals-grid" style={{ marginTop: 12 }}>
          {billingAddons.map((addon) => (
            <article className="panel professional-card" key={addon.id}>
              <h3>{addon.name}</h3>
              <strong className="detail-price">ARS ${addon.priceArs.toLocaleString('es-AR')}</strong>
              <p>{addon.description}</p>
              <button
                type="button"
                className="ghost wide"
                disabled={busyId === addon.id}
                onClick={() => buyAddon(addon.id)}
              >
                {busyId === addon.id ? <Loader2 className="spin" size={16} /> : <CreditCard size={16} />}
                Contratar pago único (ARS ${addon.priceArs.toLocaleString('es-AR')})
              </button>
            </article>
          ))}
        </div>
      </section>

      <section className="panel dashboard-section" style={{ marginTop: 24 }}>
        <div>
          <span className="eyebrow">DERECHOS DEL CONSUMIDOR · LEY 24.240</span>
          <h2>Cancelación simple y derecho de arrepentimiento</h2>
          <p>
            Podés gestionar la baja en un paso o ejercer el derecho de arrepentimiento dentro de los 10 días corridos
            desde tu panel o en la página dedicada.
          </p>
        </div>
        <Link className="ghost" to="/legal/baja">
          Botón de baja y arrepentimiento
        </Link>
      </section>
    </div>
  )
}
