import { useEffect, useState, type FormEvent } from 'react'
import { Building2, Home, ShieldCheck, UserRound, UsersRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth, type SelfAssignableRole } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'

const roles: { role: SelfAssignableRole; title: string; description: string; icon: typeof Home }[] = [
  { role: 'BUYER', title: 'Busco propiedad', description: 'Guardar favoritos, contactar anunciantes y agendar visitas.', icon: UserRound },
  { role: 'OWNER', title: 'Soy propietario', description: 'Publicar gratis, recibir consultas y comparar propuestas profesionales.', icon: Home },
  { role: 'AGENT', title: 'Soy corredor', description: 'Perfil profesional, matrícula, captaciones, propuestas y CRM.', icon: UsersRound },
  { role: 'AGENCY', title: 'Soy inmobiliaria', description: 'Equipo, cartera, oportunidades de captación y reputación.', icon: Building2 },
]

export function RegisterPage() {
  const { registerEmail, firebaseConfigured } = useAuth()
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<SelfAssignableRole>('OWNER')
  const [acceptedLegal, setAcceptedLegal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(
    () =>
      applySeo({
        title: 'Crear cuenta | PropTrust',
        description: 'Registrate gratis en PropTrust como comprador, propietario, corredor o inmobiliaria.',
        canonicalPath: '/registro',
        noIndex: true,
      }),
    [],
  )

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (!displayName.trim() || !email.trim() || password.length < 6) {
      setError('Completá nombre, email y una contraseña de al menos 6 caracteres.')
      return
    }
    if (!acceptedLegal) {
      setError('Debés aceptar los Términos de Uso y la Política de Privacidad (Ley 25.326).')
      return
    }
    if (!firebaseConfigured) {
      navigate('/panel')
      return
    }
    setBusy(true)
    try {
      await registerEmail(email.trim(), password, displayName.trim(), role, acceptedLegal)
      navigate('/panel', { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-shell auth-page">
      <div className="register-wrap">
        <form className="auth-card panel" onSubmit={submit} noValidate>
          <Link to="/" className="brand">
            <div className="brand-mark">
              <ShieldCheck size={22} />
            </div>
            <span>PropTrust</span>
          </Link>
          <div>
            <span className="eyebrow">CREAR CUENTA</span>
            <h1>¿Cómo vas a usar PropTrust?</h1>
            <p>
              Elegí tu perfil inicial. Por seguridad, el rol queda fijado al completar el alta y los roles
              administrativos nunca pueden autoasignarse.
            </p>
          </div>
          {!firebaseConfigured && (
            <div className="notice warning">Modo demo activo. Podés recorrer el onboarding sin crear una cuenta real.</div>
          )}
          <div className="role-grid" role="radiogroup" aria-label="Tipo de cuenta">
            {roles.map(({ role: r, title, description, icon: Icon }) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={role === r}
                className={`role-card ${role === r ? 'selected' : ''}`}
                onClick={() => setRole(r)}
              >
                <Icon size={20} />
                <span>
                  <b>{title}</b>
                  <small>{description}</small>
                </span>
              </button>
            ))}
          </div>
          <label htmlFor="reg-name">
            Nombre o razón social
            <input
              id="reg-name"
              name="name"
              autoComplete="name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Tu nombre"
              required
            />
          </label>
          <label htmlFor="reg-email">
            Email
            <input
              id="reg-email"
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tu@email.com"
              required
            />
          </label>
          <label htmlFor="reg-pass">
            Contraseña
            <input
              id="reg-pass"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              required
            />
          </label>
          <label className="check-row" style={{ marginTop: 4 }}>
            <input
              type="checkbox"
              checked={acceptedLegal}
              onChange={(e) => setAcceptedLegal(e.target.checked)}
              required
            />
            <span>
              <b>Acepto Términos, Privacidad (Ley 25.326) y aviso legal</b>
              <small>
                Leí y acepto los{' '}
                <Link className="text-link" to="/legal/terminos" target="_blank">
                  Términos de Uso
                </Link>{' '}
                y la{' '}
                <Link className="text-link" to="/legal/privacidad" target="_blank">
                  Política de Privacidad
                </Link>
                . Entiendo que PropTrust es una plataforma tecnológica y no ejerce corretaje inmobiliario (Ley 2340
                CABA).
              </small>
            </span>
          </label>
          {error && (
            <div className="notice error" role="alert">
              {error}
            </div>
          )}
          <button type="submit" className="primary wide" disabled={busy}>
            {busy ? 'Creando cuenta…' : 'Crear cuenta'}
          </button>
          <div className="auth-foot">
            ¿Ya tenés cuenta?{' '}
            <Link className="text-link" to="/ingresar">
              Ingresar
            </Link>
          </div>
        </form>
      </div>
    </div>
  )
}
