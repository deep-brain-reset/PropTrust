import { useEffect, useState } from 'react'
import { ArrowLeft, Bath, BedDouble, CheckCircle2, Loader2, MapPin, Ruler, ShieldCheck } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { firebaseConfigured } from '../lib/firebase'
import { CABA_NEIGHBORHOODS, findNeighborhoodBySlug } from '../lib/neighborhoods'
import { applySeo } from '../lib/seo'
import { listPublishedByNeighborhood } from '../services/properties'
import type { PropertyRecord } from '../types/domain'

export function NeighborhoodPropertiesPage() {
  const { barrio = '' } = useParams()
  const info = findNeighborhoodBySlug(barrio)
  const [properties, setProperties] = useState<PropertyRecord[]>([])
  const [loading, setLoading] = useState(firebaseConfigured)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!info) {
      return applySeo({
        title: 'Barrio no encontrado | PropTrust',
        description: 'Explorá propiedades en CABA por barrio.',
        canonicalPath: `/propiedades/caba/${barrio}`,
        noIndex: true,
      })
    }
    return applySeo({
      title: `Propiedades en ${info.name}, CABA | Venta y Alquiler | PropTrust`,
      description: `Explorá propiedades publicadas en ${info.name}, ${info.city}. ${info.summary} Property Score y profesionales verificados.`,
      canonicalPath: `/propiedades/caba/${info.slug}`,
      structuredData: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `Propiedades en ${info.name}, CABA | PropTrust`,
          description: info.summary,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Inicio', item: '/' },
            { '@type': 'ListItem', position: 2, name: 'Propiedades', item: '/propiedades' },
            { '@type': 'ListItem', position: 3, name: `${info.name}, CABA`, item: `/propiedades/caba/${info.slug}` },
          ],
        },
      ],
    })
  }, [info, barrio])

  useEffect(() => {
    if (!firebaseConfigured || !info) {
      setLoading(false)
      return
    }
    setLoading(true)
    listPublishedByNeighborhood(info.slug)
      .then(setProperties)
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudieron cargar las propiedades del barrio.'))
      .finally(() => setLoading(false))
  }, [info])

  if (!info) {
    return (
      <div className="page-shell">
        <div className="panel access-panel">
          <h1>Barrio no encontrado</h1>
          <p>Seleccioná uno de los barrios de CABA disponibles o explorá el catálogo completo.</p>
          <Link className="primary" to="/propiedades">
            Ver todas las propiedades
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="page-shell">
      <div className="page-topbar">
        <Link to="/propiedades" className="text-link">
          <ArrowLeft size={16} />
          Todas las propiedades
        </Link>
        <span className="eyebrow">CABA · {info.name.toUpperCase()}</span>
      </div>

      <div className="catalog-head">
        <div>
          <h1>Propiedades en {info.name}, CABA</h1>
          <p>{info.summary}</p>
          <div className="trust-row" style={{ marginTop: 12 }}>
            {info.highlights.map((h) => (
              <span key={h}>
                <CheckCircle2 size={15} /> {h}
              </span>
            ))}
          </div>
        </div>
        <Link className="primary" to="/publicar">
          Publicar en {info.name} gratis
        </Link>
      </div>

      {error && <div className="notice error">{error}</div>}
      {loading && (
        <div className="catalog-empty">
          <Loader2 className="spin" /> Cargando propiedades en {info.name}…
        </div>
      )}

      {!loading && properties.length > 0 && (
        <div className="catalog-grid">
          {properties.map((p) => (
            <Link className="property-card" key={p.id} to={`/propiedad/${p.id}`}>
              <div
                className="property-image"
                style={{
                  backgroundImage: `url(${p.imageUrls[0] || 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=1200&q=80'})`,
                }}
              >
                <span className="score-badge">
                  {p.propertyScore == null ? 'Score pendiente' : `Score ${p.propertyScore}/100`}
                </span>
              </div>
              <div className="property-body">
                <div className="eyebrow">
                  {p.operation === 'sale' ? 'VENTA' : p.operation === 'rent' ? 'ALQUILER' : 'TEMPORARIO'}
                </div>
                <h3>{p.title}</h3>
                <div className="location">
                  <MapPin size={15} />
                  {p.publicZoneLabel || `${p.neighborhood}, ${p.city}`}
                </div>
                <strong className="price">
                  {p.currency} {p.price.toLocaleString('es-AR')}
                </strong>
                <div className="facts">
                  <span>
                    <BedDouble size={16} />
                    {p.rooms} amb.
                  </span>
                  <span>
                    <Bath size={16} />
                    {p.bathrooms}
                  </span>
                  <span>
                    <Ruler size={16} />
                    {p.areaM2} m²
                  </span>
                </div>
                <div className="card-meta">
                  <ShieldCheck size={15} />
                  {p.acceptsAgencyProposals ? 'Acepta propuestas profesionales' : 'Dueño directo'}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {!loading && properties.length === 0 && (
        <div className="panel form-panel" style={{ marginTop: 18 }}>
          <h2>Todavía no hay publicaciones activas en {info.name}</h2>
          <p>
            ¿Tenés una propiedad en {info.name}? Publicala gratis como dueño directo o habilitá propuestas de
            profesionales verificados.
          </p>
          <div className="header-actions" style={{ marginTop: 12 }}>
            <Link className="primary" to="/publicar">
              Publicar en {info.name}
            </Link>
            <Link className="ghost" to="/propiedades">
              Explorar otros barrios
            </Link>
          </div>
        </div>
      )}

      <section className="panel form-panel" style={{ marginTop: 28 }}>
        <span className="eyebrow">EXPLORAR OTROS BARRIOS DE CABA</span>
        <div className="proposal-services" style={{ marginTop: 12 }}>
          {CABA_NEIGHBORHOODS.map((n) => (
            <Link
              key={n.slug}
              to={`/propiedades/caba/${n.slug}`}
              className={n.slug === info.slug ? 'primary compact' : 'ghost compact'}
            >
              {n.name}
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
