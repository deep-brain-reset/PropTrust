import { useEffect, useState } from 'react'
import { ArrowLeft, BadgeCheck, Building2, CheckCircle2, Loader2, ShieldCheck, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import { enrollInFoundersProgram, fetchPublicBillingOverview, type PublicBillingOverview } from '../services/billing'

export function FoundersPage() {
  const { user, profile, firebaseConfigured, refreshProfile } = useAuth()
  const [overview, setOverview] = useState<PublicBillingOverview | null>(null)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(
    () =>
      applySeo({
        title: 'Programa Fundadores para inmobiliarias | PropTrust',
        description:
          'Acceso de lanzamiento para las primeras 50 inmobiliarias y corredores de PropTrust: 90 días sin comisión de plataforma y sin débito automático.',
        canonicalPath: '/fundadores',
      }),
    [],
  )

  useEffect(() => {
    fetchPublicBillingOverview().then(setOverview).catch(() => {})
  }, [])

  const isEligibleRole =
    profile?.role === 'AGENT' ||
    profile?.role === 'AGENCY' ||
    profile?.role === 'ADMIN' ||
    profile?.role === 'SUPER_ADMIN'

  async function enroll() {
    setError('')
    setMessage('')
    if (!consent) {
      setError('Confirmá la casilla de consentimiento expreso (sin débito automático) para continuar.')
      return
    }
    if (!firebaseConfigured || !user) {
      setMessage('Simulación local validada. Con sesión activa, el servidor asignará tu número de cupo atómico.')
      return
    }
    setBusy(true)
    try {
      const res = await enrollInFoundersProgram(consent)
      await refreshProfile()
      fetchPublicBillingOverview().then(setOverview).catch(() => {})
      setMessage(
        `¡Inscripción confirmada! Cupo #${res.cohortNumber}/50 activo hasta el ${new Date(res.expiresAt).toLocaleDateString('es-AR')}. Sin débito automático.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la inscripción.')
    } finally {
      setBusy(false)
    }
  }

  const used = overview?.founders.usedSlots ?? 0
  const max = overview?.founders.maxSlots ?? 50
  const remaining = Math.max(0, max - used)

  return (
    <div className="page-shell">
      <div className="page-topbar">
        <Link to="/" className="text-link">
          <ArrowLeft size={16} />
          Inicio
        </Link>
        <span className="eyebrow">LANZAMIENTO</span>
      </div>

      <section className="panel dashboard-section">
        <div>
          <span className="pill">
            <Sparkles size={15} /> {remaining} de {max} cupos disponibles
          </span>
          <h1>Programa Fundadores PropTrust</h1>
          <p>
            Una propuesta de lanzamiento para las primeras 50 inmobiliarias y corredores de CABA que quieran operar con
            publicaciones, CRM, captaciones y reputación verificable durante 90 días sin comisión de plataforma.
          </p>
          <div className="trust-row">
            <span>
              <CheckCircle2 size={17} />0% comisión de plataforma por 90 días
            </span>
            <span>
              <CheckCircle2 size={17} />Sin tarjeta ni débito automático
            </span>
            <span>
              <CheckCircle2 size={17} />Sin privilegios ocultos en ranking
            </span>
          </div>
        </div>
        <Building2 size={54} />
      </section>

      <div className="dashboard-grid">
        <article className="panel dashboard-card">
          <Building2 />
          <div>
            <strong>
              {used}/{max}
            </strong>
            <span>Cupos ocupados</span>
          </div>
          <span className="muted-text">Tope estricto validado en servidor</span>
        </article>
        <article className="panel dashboard-card">
          <BadgeCheck />
          <div>
            <strong>90 días</strong>
            <span>Sin comisión de plataforma</span>
          </div>
          <span className="muted-text">Al vencer, pasa a lectura gratuita</span>
        </article>
        <article className="panel dashboard-card">
          <ShieldCheck />
          <div>
            <strong>0%</strong>
            <span>Cobros automáticos ocultos</span>
          </div>
          <span className="muted-text">Requiere suscripción voluntaria posterior</span>
        </article>
        <article className="panel dashboard-card">
          <Sparkles />
          <div>
            <strong>Igualdad</strong>
            <span>Mismas reglas de ranking</span>
          </div>
          <span className="muted-text">Trust Score y Property Score auditables</span>
        </article>
      </div>

      <section className="panel form-panel" style={{ marginTop: 18 }}>
        <span className="eyebrow">INSCRIPCIÓN VOLUNTARIA</span>
        <h2>Activá tu cupo Fundador (sin medio de pago)</h2>
        {error && <div className="notice error">{error}</div>}
        {message && (
          <div className="notice success">
            <CheckCircle2 size={17} />
            {message}
          </div>
        )}

        {profile?.founderStatus === 'active' ? (
          <div className="notice success">
            <CheckCircle2 size={17} />
            Ya sos parte del Programa Fundadores (cupo #{profile.founderCohortNumber ?? '—'}). Tu acceso gratuito vence
            el {profile.founderExpiresAt ? new Date(profile.founderExpiresAt).toLocaleDateString('es-AR') : '—'} y no se
            renovará automáticamente.
          </div>
        ) : !user && firebaseConfigured ? (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
            <Link className="primary" to="/registro">
              Crear cuenta de corredor o inmobiliaria
            </Link>
            <Link className="ghost" to="/ingresar">
              Ya tengo cuenta
            </Link>
          </div>
        ) : firebaseConfigured && !isEligibleRole ? (
          <div className="notice warning">
            Tu cuenta actual tiene perfil <b>{profile?.role}</b>. El Programa Fundadores aplica a cuentas de{' '}
            <b>Corredor (AGENT)</b> o <b>Inmobiliaria (AGENCY)</b>. Si sos propietario particular, tu publicación ya es
            gratuita de forma permanente.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 12 }}>
            <label className="check-row" style={{ marginTop: 0 }}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>
                <b>Confirmo mi inscripción voluntaria sin cobro automático</b>
                <small>
                  Entiendo que el Programa Fundadores otorga 90 días sin comisión de plataforma, no solicita tarjeta ni
                  activa débitos automáticos, y que al vencer deberé elegir expresamente si deseo contratar un plan pago.
                </small>
              </span>
            </label>
            <div>
              <button type="button" className="primary" disabled={busy || remaining === 0} onClick={enroll}>
                {busy ? <Loader2 className="spin" size={17} /> : <BadgeCheck size={17} />}
                {remaining === 0 ? 'Cupos agotados' : 'Activar mis 90 días Fundador'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
