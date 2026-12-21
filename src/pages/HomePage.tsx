import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Bath,
  BedDouble,
  Building2,
  CheckCircle2,
  MapPin,
  Ruler,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { CABA_NEIGHBORHOODS } from '../lib/neighborhoods'
import { applySeo } from '../lib/seo'

type Property = {
  id: string
  title: string
  location: string
  price: string
  operation: string
  rooms: number
  baths: number
  sqm: number
  score: number
  badge: string
  image: string
}

const demoProperties: Property[] = [
  {
    id: 'p1',
    title: 'Departamento luminoso con balcón',
    location: 'Palermo, CABA',
    price: 'USD 128.000',
    operation: 'Venta',
    rooms: 3,
    baths: 1,
    sqm: 62,
    score: 91,
    badge: 'Demo · Dueño directo',
    image: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'p2',
    title: 'PH reciclado con patio',
    location: 'Villa Crespo, CABA',
    price: 'USD 149.000',
    operation: 'Venta',
    rooms: 4,
    baths: 2,
    sqm: 88,
    score: 87,
    badge: 'Demo · Profesional',
    image: 'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'p3',
    title: 'Monoambiente moderno',
    location: 'Recoleta, CABA',
    price: 'ARS 650.000 / mes',
    operation: 'Alquiler',
    rooms: 1,
    baths: 1,
    sqm: 34,
    score: 84,
    badge: 'Demo · Dueño directo',
    image: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=80',
  },
]

function Logo() {
  return (
    <div className="brand">
      <div className="brand-mark">
        <ShieldCheck size={22} />
      </div>
      <span>PropTrust</span>
    </div>
  )
}

function PropertyCard({ p }: { p: Property }) {
  return (
    <article className="property-card">
      <div className="property-image" style={{ backgroundImage: `url(${p.image})` }}>
        <span className="demo-badge">{p.badge}</span>
        <span className="score-badge">Score {p.score}/100</span>
      </div>
      <div className="property-body">
        <div className="eyebrow">{p.operation}</div>
        <h3>{p.title}</h3>
        <div className="location">
          <MapPin size={15} />
          {p.location}
        </div>
        <strong className="price">{p.price}</strong>
        <div className="facts">
          <span>
            <BedDouble size={16} />
            {p.rooms} amb.
          </span>
          <span>
            <Bath size={16} />
            {p.baths}
          </span>
          <span>
            <Ruler size={16} />
            {p.sqm} m²
          </span>
        </div>
      </div>
    </article>
  )
}

export function HomePage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [op, setOp] = useState<'all' | 'sale' | 'rent' | 'temporary'>('sale')
  const [term, setTerm] = useState('')

  useEffect(
    () =>
      applySeo({
        title: 'PropTrust | Propiedades en CABA con reputación verificable',
        description:
          'Marketplace inmobiliario AI-first para Argentina (CABA) con dueños directos, inmobiliarias verificadas, Property Score y Trust Score auditable.',
        canonicalPath: '/',
        structuredData: [
          {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'PropTrust',
            description: 'Marketplace inmobiliario con reputación verificable para Argentina.',
          },
          {
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: 'PropTrust',
            description: 'Plataforma tecnológica inmobiliaria y software SaaS para el mercado argentino.',
          },
        ],
      }),
    [],
  )

  function handleSearch(e: FormEvent) {
    e.preventDefault()
    const params = new URLSearchParams()
    if (op !== 'all') params.set('op', op)
    if (term.trim()) params.set('q', term.trim())
    const qs = params.toString()
    navigate(qs ? `/propiedades?${qs}` : '/propiedades')
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <Link to="/">
          <Logo />
        </Link>
        <nav aria-label="Navegación principal">
          <Link to="/propiedades">Propiedades</Link>
          <Link to="/profesionales">Profesionales</Link>
          <Link to="/fundadores">Fundadores</Link>
          <Link to="/planes">Planes</Link>
          <a href="#como-funciona">Cómo funciona</a>
        </nav>
        <div className="header-actions">
          {user ? (
            <Link className="ghost" to="/panel">
              Mi panel
            </Link>
          ) : (
            <Link className="ghost" to="/ingresar">
              Ingresar
            </Link>
          )}
          <Link className="primary" to="/publicar">
            Publicar gratis
          </Link>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <span className="pill">
              <Sparkles size={15} /> Marketplace inmobiliario AI-first · CABA, Argentina
            </span>
            <h1>
              Encontrá una propiedad. <span>Conocé quién está detrás.</span>
            </h1>
            <p>
              Propiedades, dueños directos e inmobiliarias con información clara, privacidad protegida y reputación
              auditable.
            </p>
            <search>
              <form className="search-box" onSubmit={handleSearch}>
                <select aria-label="Operación" value={op} onChange={(e) => setOp(e.target.value as typeof op)}>
                  <option value="sale">Comprar</option>
                  <option value="rent">Alquilar</option>
                  <option value="temporary">Temporario</option>
                  <option value="all">Todas</option>
                </select>
                <input
                  type="search"
                  aria-label="Buscar por barrio, ciudad o tipo"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="Barrio de CABA (ej. Palermo, Caballito, Belgrano)"
                />
                <button type="submit" className="primary">
                  <Search size={18} />
                  Buscar
                </button>
              </form>
            </search>
            <div className="trust-row">
              <span>
                <CheckCircle2 size={17} />Dueños particulares publican gratis
              </span>
              <span>
                <ShieldCheck size={17} />Identidad y matrícula verificables
              </span>
              <span>
                <Star size={17} />Reseñas con operación verificada
              </span>
            </div>
          </div>
          <div className="hero-panel">
            <div className="score-card">
              <div>
                <small>Trust Score</small>
                <strong>96</strong>
                <span>/100</span>
              </div>
              <ShieldCheck size={38} />
            </div>
            <div className="mini-card">
              <div className="avatar">
                <Building2 />
              </div>
              <div>
                <b>Estudio Demo</b>
                <span>Profesional de demostración</span>
              </div>
              <div className="rating">
                <Star size={15} />
                4,9
              </div>
            </div>
            <div className="mini-card">
              <Users />
              <div>
                <b>Marketplace inverso</b>
                <span>Los profesionales compiten con datos transparentes por captar tu propiedad.</span>
              </div>
            </div>
          </div>
        </section>

        <section className="stats">
          <div>
            <strong>ARS $0</strong>
            <span>para dueños particulares</span>
          </div>
          <div>
            <strong>50 cupos</strong>
            <span>Fundadores · 90 días sin comisión</span>
          </div>
          <div>
            <strong>2 scores</strong>
            <span>Property Score & Trust Score</span>
          </div>
          <div>
            <strong>100%</strong>
            <span>dirección exacta protegida</span>
          </div>
        </section>

        <section id="propiedades" className="section">
          <div className="section-head">
            <div>
              <span className="eyebrow">EXPLORAR POR BARRIO · CABA</span>
              <h2>Propiedades destacadas y zonas</h2>
              <p>Las tarjetas siguientes son ejemplos visuales de UX. Explorá publicaciones activas por barrio.</p>
            </div>
            <Link className="link-btn" to="/propiedades">
              Ver catálogo <ArrowRight size={17} />
            </Link>
          </div>
          <div className="proposal-services" style={{ marginBottom: 24 }}>
            {CABA_NEIGHBORHOODS.map((n) => (
              <Link key={n.slug} to={`/propiedades/caba/${n.slug}`} className="ghost compact">
                <MapPin size={14} /> {n.name}
              </Link>
            ))}
          </div>
          <div className="property-grid">
            {demoProperties.map((p) => (
              <PropertyCard key={p.id} p={p} />
            ))}
          </div>
        </section>

        <section id="como-funciona" className="section muted">
          <div className="section-head">
            <div>
              <span className="eyebrow">MARKETPLACE INVERSO</span>
              <h2>El dueño publica. Los profesionales compiten.</h2>
            </div>
          </div>
          <div className="steps">
            <div className="step">
              <span>01</span>
              <h3>Publicá gratis</h3>
              <p>El propietario crea su aviso con dirección exacta privada y decide si recibe propuestas.</p>
            </div>
            <div className="step">
              <span>02</span>
              <h3>Recibí propuestas</h3>
              <p>Corredores e inmobiliarias proponen rango de tasación, comisión, plazo y estrategia.</p>
            </div>
            <div className="step">
              <span>03</span>
              <h3>Compará reputación</h3>
              <p>Trust Score, matrícula verificada y operaciones validadas respaldan la elección.</p>
            </div>
            <div className="step">
              <span>04</span>
              <h3>Elegí con datos</h3>
              <p>El propietario acepta, rechaza o continúa como dueño directo sin presión.</p>
            </div>
          </div>
        </section>

        <section id="profesionales" className="section professional">
          <div>
            <span className="eyebrow">PARA INMOBILIARIAS Y CORREDORES</span>
            <h2>Convertí reputación en captaciones.</h2>
            <p>
              Perfil profesional, CRM, oportunidades de captación, propuestas comparables, asistente IA controlado y
              planes claros en ARS vía Mercado Pago.
            </p>
            <div className="header-actions" style={{ flexWrap: 'wrap' }}>
              <Link className="primary" to="/fundadores">
                Programa Fundadores <ArrowRight size={18} />
              </Link>
              <Link className="ghost" to="/planes">
                Ver planes en ARS
              </Link>
            </div>
          </div>
          <div className="professional-panel">
            <div className="metric">
              <span>Trust Score</span>
              <strong>—</strong>
              <small>Solo con evidencia real</small>
            </div>
            <div className="metric">
              <span>Fundadores</span>
              <strong>90d</strong>
              <small>Sin débito automático</small>
            </div>
            <div className="metric">
              <span>Planes ARS</span>
              <strong>3</strong>
              <small>Basic, Pro y Enterprise</small>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <Logo />
        <span>Plataforma tecnológica · No ejerce corretaje inmobiliario (Ley 2340 CABA)</span>
        <span>
          <Link to="/planes">Planes</Link> · <Link to="/fundadores">Fundadores</Link> ·{' '}
          <Link to="/legal/terminos">Términos</Link> · <Link to="/legal/privacidad">Privacidad</Link> ·{' '}
          <Link to="/legal/baja">Botón de baja y arrepentimiento</Link>
        </span>
        <span>© 2026 PropTrust</span>
      </footer>
    </div>
  )
}
