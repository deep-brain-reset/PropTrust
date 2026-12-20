import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CheckCircle2, Eye, EyeOff, KeyRound, LogIn, ShieldCheck } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'

export function LoginPage() {
  const { signInEmail, signInGoogle, sendPasswordReset, firebaseConfigured } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/panel'

  useEffect(
    () =>
      applySeo({
        title: 'Ingresar | PropTrust',
        description: 'Acceso a tu cuenta de PropTrust.',
        canonicalPath: '/ingresar',
        noIndex: true,
      }),
    [],
  )

  async function run(action: () => Promise<void>) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await action()
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.')
    } finally {
      setBusy(false)
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Completá email y contraseña.')
      return
    }
    run(() => signInEmail(email.trim(), password))
  }

  async function handleReset() {
    setError('')
    setNotice('')
    if (!email.trim()) {
      setError('Ingresá tu email arriba y luego tocá "Recuperar contraseña".')
      return
    }
    if (!firebaseConfigured) {
      setNotice('Modo demo: en producción se enviará un enlace de recuperación de acceso a tu correo.')
      return
    }
    setBusy(true)
    try {
      await sendPasswordReset(email.trim())
      setNotice(`Enviamos instrucciones para restablecer tu contraseña a ${email.trim()}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el correo de recuperación.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page-shell auth-page">
      <form className="auth-card panel" onSubmit={handleSubmit} noValidate>
        <Link to="/" className="brand">
          <div className="brand-mark">
            <ShieldCheck size={22} />
          </div>
          <span>PropTrust</span>
        </Link>
        <div>
          <span className="eyebrow">ACCESO</span>
          <h1>Ingresá a tu cuenta</h1>
          <p>Administrá publicaciones, consultas, propuestas, suscripción y reputación desde un único panel.</p>
        </div>

        {!firebaseConfigured && (
          <div className="notice warning">
            Modo demo activo: faltan las variables de Firebase. La interfaz funciona, pero no habrá autenticación real
            hasta configurar el proyecto.
          </div>
        )}

        <label htmlFor="login-email">
          Email
          <input
            id="login-email"
            name="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="tu@email.com"
            required
          />
        </label>

        <label htmlFor="login-password">
          Contraseña
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="login-password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="ghost compact"
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              onClick={() => setShowPassword((prev) => !prev)}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </label>

        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="notice success" role="status" aria-live="polite">
            <CheckCircle2 size={17} />
            <span>{notice}</span>
          </div>
        )}

        <button type="submit" className="primary wide" disabled={busy || !firebaseConfigured}>
          <LogIn size={17} />
          Ingresar
        </button>
        <button
          type="button"
          className="ghost wide"
          disabled={busy || !firebaseConfigured}
          onClick={() => run(signInGoogle)}
        >
          Continuar con Google
        </button>
        <button type="button" className="link-btn" style={{ justifyContent: 'center' }} disabled={busy} onClick={handleReset}>
          <KeyRound size={15} />
          ¿Olvidaste tu contraseña? Recuperar acceso
        </button>
        <div className="auth-foot">
          ¿No tenés cuenta?{' '}
          <Link className="text-link" to="/registro">
            Crear cuenta
          </Link>
        </div>
        <Link className="text-link" to="/">
          ← Volver al inicio
        </Link>
      </form>
    </div>
  )
}
