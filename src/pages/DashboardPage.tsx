import { useEffect, useState } from 'react'
import {
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Heart,
  Home,
  LogOut,
  MailWarning,
  MessageSquare,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth, type SelfAssignableRole } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import { listAssignedLeads, listOwnerVisits } from '../services/crm'
import { listOwnerProperties } from '../services/properties'
import { getProfessionalProfile } from '../services/professionals'

export function DashboardPage() {
  const { profile, user, logout, selectRole, resendVerificationEmail, firebaseConfigured } = useAuth()
  const [counts, setCounts] = useState({ properties: 0, leads: 0, visits: 0, trustScore: null as number | null })
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(
    () =>
      applySeo({
        title: 'Panel de operaciones | PropTrust',
        description: 'Centro de operaciones privado de PropTrust.',
        canonicalPath: '/panel',
        noIndex: true,
      }),
    [],
  )

  const name = profile?.displayName || user?.displayName || 'Usuario demo'
  const role = profile?.role || (firebaseConfigured ? 'BUYER' : 'DEMO')
  const isProfessional = role === 'AGENT' || role === 'AGENCY' || role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'DEMO'
  const canHaveProfessionalProfile = role === 'AGENT' || role === 'AGENCY' || role === 'DEMO'
  const isOwner = role === 'OWNER' || role === 'AGENT' || role === 'AGENCY' || role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'DEMO'
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'DEMO'
  const hasCrm = isProfessional || isOwner
  const needsRoleOnboarding = Boolean(firebaseConfigured && user && profile && profile.onboardingCompleted === false)

  useEffect(() => {
    if (!firebaseConfigured || !user) return
    Promise.all([
      listOwnerProperties(user.uid).catch(() => []),
      listAssignedLeads(user.uid).catch(() => []),
      listOwnerVisits(user.uid).catch(() => []),
      canHaveProfessionalProfile ? getProfessionalProfile(user.uid).catch(() => null) : Promise.resolve(null),
    ]).then(([props, leads, visits, prof]) => {
      setCounts({
        properties: props.length,
        leads: leads.length,
        visits: visits.length,
        trustScore: prof?.trustScore ?? null,
      })
    })
  }, [firebaseConfigured, user, canHaveProfessionalProfile])

  async function pickInitialRole(nextRole: SelfAssignableRole) {
    setBusy(true)
    setError('')
    try {
      await selectRole(nextRole)
      setNotice(`Perfil configurado como ${nextRole}. Por seguridad, el rol quedó fijado.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el perfil.')
    } finally {
      setBusy(false)
    }
  }

  async function handleResendVerification() {
    setBusy(true)
    setError('')
    try {
      await resendVerificationEmail()
      setNotice('Te reenviamos el correo de verificación.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo reenviar el correo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-shell dashboard-page">
      <header className="dashboard-header">
        <Link to="/" className="brand">
          <div className="brand-mark">
            <ShieldCheck size={22} />
          </div>
          <span>PropTrust</span>
        </Link>
        <div className="dashboard-user">
          <span>
            <b>{name}</b>
            <small>
              {role} · {profile?.plan || 'owner_free'}
            </small>
          </span>
          {user && (
            <button type="button" className="ghost compact" onClick={logout}>
              <LogOut size={16} />
              Salir
            </button>
          )}
        </div>
      </header>

      <main className="dashboard-main">
        {!firebaseConfigured && (
          <div className="notice warning">
            Modo demo: la navegación y formularios están activos; persistencia y sesión real se habilitan al cargar las
            variables de Firebase.
          </div>
        )}
        {firebaseConfigured && user && !user.emailVerified && (
          <div className="notice warning" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <MailWarning size={17} /> Tu correo ({user.email}) aún no está verificado.
            </span>
            <button type="button" className="ghost compact" disabled={busy} onClick={handleResendVerification}>
              Reenviar verificación
            </button>
          </div>
        )}
        {error && <div className="notice error">{error}</div>}
        {notice && (
          <div className="notice success">
            <CheckCircle2 size={17} />
            {notice}
          </div>
        )}

        {needsRoleOnboarding && (
          <section className="panel form-panel" style={{ marginBottom: 20 }}>
            <span className="eyebrow">COMPLETÁ TU ONBOARDING</span>
            <h2>Elegí cómo vas a operar en PropTrust</h2>
            <p>Esta selección se guarda una única vez para proteger los permisos de tu cuenta.</p>
            <div className="header-actions" style={{ flexWrap: 'wrap', marginTop: 12 }}>
              {(['BUYER', 'OWNER', 'AGENT', 'AGENCY'] as SelfAssignableRole[]).map((r) => (
                <button key={r} type="button" className="primary" disabled={busy} onClick={() => pickInitialRole(r)}>
                  {r === 'BUYER' ? 'Busco propiedad' : r === 'OWNER' ? 'Soy propietario' : r === 'AGENT' ? 'Soy corredor' : 'Soy inmobiliaria'}
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="section-head compact-head">
          <div>
            <span className="eyebrow">PANEL</span>
            <h1>Centro de operaciones</h1>
            <p>Publicaciones, propuestas, leads, visitas, suscripción y reputación en un único lugar.</p>
          </div>
          {isOwner && (
            <Link to="/publicar" className="primary">
              <Plus size={17} />
              Publicar propiedad
            </Link>
          )}
        </div>

        <div className="dashboard-grid">
          <article className="panel dashboard-card">
            <Home />
            <div>
              <strong>{counts.properties}</strong>
              <span>Propiedades</span>
            </div>
            {isOwner ? <Link to="/mis-propiedades">Gestionar cartera →</Link> : <Link to="/propiedades">Explorar →</Link>}
          </article>
          <article className="panel dashboard-card">
            <MessageSquare />
            <div>
              <strong>{counts.leads}</strong>
              <span>Leads en CRM</span>
            </div>
            {hasCrm ? <Link to="/crm">Abrir CRM →</Link> : <Link to="/favoritos">Mis consultas →</Link>}
          </article>
          <article className="panel dashboard-card">
            <CalendarDays />
            <div>
              <strong>{counts.visits}</strong>
              <span>Visitas recibidas</span>
            </div>
            {hasCrm ? <Link to="/crm">Ver agenda →</Link> : <Link to="/favoritos">Mis visitas →</Link>}
          </article>
          <article className="panel dashboard-card">
            <Building2 />
            <div>
              <strong>{counts.trustScore != null ? `${counts.trustScore}/100` : '—'}</strong>
              <span>Trust Score</span>
            </div>
            {canHaveProfessionalProfile ? (
              <Link to="/perfil-profesional">Gestionar perfil →</Link>
            ) : (
              <span className="muted-text">Plan: {profile?.plan || 'owner_free'}</span>
            )}
          </article>
        </div>

        <div className="dashboard-actions-grid">
          <Link className="panel quick-action" to="/favoritos">
            <Heart />
            <span>
              <b>Favoritos, consultas y visitas</b>
              <small>Seguimiento personal como comprador o interesado.</small>
            </span>
          </Link>
          {isOwner && (
            <Link className="panel quick-action" to="/mis-propiedades">
              <Home />
              <span>
                <b>Gestionar mi cartera</b>
                <small>Editar datos públicos/privados, pausar o cerrar avisos.</small>
              </span>
            </Link>
          )}
          <Link className="panel quick-action" to="/propiedades">
            <Search />
            <span>
              <b>Explorar propiedades</b>
              <small>Catálogo público y páginas por barrio de CABA.</small>
            </span>
          </Link>
          {isProfessional && (
            <Link className="panel quick-action" to="/oportunidades">
              <ClipboardList />
              <span>
                <b>Buscar captaciones</b>
                <small>Propietarios que aceptan propuestas y mis envíos.</small>
              </span>
            </Link>
          )}
          {isOwner && (
            <Link className="panel quick-action" to="/propuestas">
              <ShieldCheck />
              <span>
                <b>Comparar propuestas</b>
                <small>Rango, comisión, plazo y estrategia.</small>
              </span>
            </Link>
          )}
          {hasCrm && (
            <Link className="panel quick-action" to="/crm">
              <CalendarDays />
              <span>
                <b>CRM y visitas</b>
                <small>Pipeline comercial, agenda y asistente IA.</small>
              </span>
            </Link>
          )}
          {canHaveProfessionalProfile && (
            <Link className="panel quick-action" to="/perfil-profesional">
              <BadgeCheck />
              <span>
                <b>Perfil y matrícula</b>
                <small>Documentación privada, verificación y Trust Score.</small>
              </span>
            </Link>
          )}
          <Link className="panel quick-action" to="/mi-plan">
            <CreditCard />
            <span>
              <b>Mi plan y facturación</b>
              <small>Suscripción ARS, comprobantes y botón de baja.</small>
            </span>
          </Link>
          {isAdmin && (
            <Link className="panel quick-action" to="/admin">
              <ShieldCheck />
              <span>
                <b>Super Admin</b>
                <small>Verificaciones, operaciones y auditoría.</small>
              </span>
            </Link>
          )}
          {isAdmin && (
            <Link className="panel quick-action" to="/admin/ingresos">
              <TrendingUp />
              <span>
                <b>Ingresos y Mercado Pago</b>
                <small>MRR, conciliación, reembolsos y CSV ARCA.</small>
              </span>
            </Link>
          )}
        </div>
      </main>
    </div>
  )
}
