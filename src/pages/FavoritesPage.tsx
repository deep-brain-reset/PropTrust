import { useEffect, useState } from 'react'
import { ArrowLeft, CalendarDays, Heart, Loader2, MapPin, MessageSquare, Trash2, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import { listRequesterLeads, listRequesterVisits, updateVisitStatus } from '../services/crm'
import { listUserFavorites, removeFavorite } from '../services/favorites'
import { getProperty } from '../services/properties'
import type { LeadRecord, PropertyRecord, VisitRequest } from '../types/domain'

export function FavoritesPage() {
  const { user, firebaseConfigured } = useAuth()
  const [favProperties, setFavProperties] = useState<PropertyRecord[]>([])
  const [myLeads, setMyLeads] = useState<LeadRecord[]>([])
  const [myVisits, setMyVisits] = useState<VisitRequest[]>([])
  const [loading, setLoading] = useState(firebaseConfigured)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  useEffect(
    () =>
      applySeo({
        title: 'Favoritos, consultas y visitas | PropTrust',
        description: 'Tu seguimiento personal de propiedades guardadas, consultas enviadas y visitas agendadas.',
        canonicalPath: '/favoritos',
        noIndex: true,
      }),
    [],
  )

  useEffect(() => {
    if (!firebaseConfigured || !user) {
      setLoading(false)
      return
    }
    const uid = user.uid
    Promise.all([listUserFavorites(uid), listRequesterLeads(uid), listRequesterVisits(uid)])
      .then(async ([favs, leads, visits]) => {
        setMyLeads(leads)
        setMyVisits(visits)
        const loaded = await Promise.all(favs.map((f) => getProperty(f.propertyId).catch(() => null)))
        setFavProperties(loaded.filter((p): p is PropertyRecord => Boolean(p && p.status === 'published')))
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudo cargar tu actividad.'))
      .finally(() => setLoading(false))
  }, [firebaseConfigured, user])

  async function handleRemoveFav(propertyId: string) {
    if (!user) return
    setBusy(propertyId)
    try {
      await removeFavorite(user.uid, propertyId)
      setFavProperties((prev) => prev.filter((p) => p.id !== propertyId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo quitar de favoritos.')
    } finally {
      setBusy('')
    }
  }

  async function handleCancelVisit(visitId: string) {
    setBusy(visitId)
    try {
      await updateVisitStatus(visitId, 'cancelled')
      setMyVisits((prev) => prev.map((v) => (v.id === visitId ? { ...v, status: 'cancelled' } : v)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cancelar la visita.')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="page-shell">
      <div className="page-topbar">
        <Link to="/panel" className="text-link">
          <ArrowLeft size={16} />
          Panel
        </Link>
        <span className="eyebrow">ACTIVIDAD DEL COMPRADOR</span>
      </div>

      <div className="catalog-head">
        <div>
          <h1>Favoritos, consultas y visitas</h1>
          <p>Seguí las propiedades que guardaste y administrá tus solicitudes de visita.</p>
        </div>
        <Link className="primary" to="/propiedades">
          Explorar propiedades
        </Link>
      </div>

      {error && <div className="notice error">{error}</div>}
      {loading && (
        <div className="catalog-empty">
          <Loader2 className="spin" /> Cargando tu actividad…
        </div>
      )}

      {!loading && (
        <>
          <section className="panel form-panel">
            <div className="crm-title">
              <Heart />
              <div>
                <h2>Propiedades guardadas ({favProperties.length})</h2>
              </div>
            </div>
            {favProperties.length === 0 ? (
              <p className="muted-text">Todavía no guardaste propiedades en favoritos.</p>
            ) : (
              <div className="professionals-grid" style={{ marginTop: 12 }}>
                {favProperties.map((p) => (
                  <article className="panel professional-card" key={p.id}>
                    <h3>{p.title}</h3>
                    <p>
                      <MapPin size={14} /> {p.neighborhood}, {p.city}
                    </p>
                    <strong className="detail-price">
                      {p.currency} {p.price.toLocaleString('es-AR')}
                    </strong>
                    <div className="header-actions">
                      <Link className="primary compact" to={`/propiedad/${p.id}`}>
                        Ver ficha
                      </Link>
                      <button
                        type="button"
                        className="ghost compact"
                        disabled={busy === p.id}
                        onClick={() => handleRemoveFav(p.id!)}
                      >
                        <Trash2 size={14} /> Quitar
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="panel form-panel" style={{ marginTop: 18 }}>
            <div className="crm-title">
              <CalendarDays />
              <div>
                <h2>Mis visitas solicitadas ({myVisits.length})</h2>
              </div>
            </div>
            {myVisits.length === 0 ? (
              <p className="muted-text">No solicitaste visitas todavía.</p>
            ) : (
              <div className="visits-grid" style={{ marginTop: 12 }}>
                {myVisits.map((v) => (
                  <article className={`panel visit-card visit-${v.status}`} key={v.id}>
                    <div className="visit-card-head">
                      <div>
                        <span className="eyebrow">
                          {v.requestedDate} · {v.requestedTime}
                        </span>
                        <h3>{v.propertyTitle}</h3>
                      </div>
                      <span className="status-pill">{v.status}</span>
                    </div>
                    {v.notes && <p>{v.notes}</p>}
                    {v.status === 'pending' && (
                      <button
                        type="button"
                        className="ghost"
                        disabled={busy === v.id}
                        onClick={() => handleCancelVisit(v.id!)}
                      >
                        <XCircle size={15} /> Cancelar visita
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="panel form-panel" style={{ marginTop: 18 }}>
            <div className="crm-title">
              <MessageSquare />
              <div>
                <h2>Mis consultas enviadas ({myLeads.length})</h2>
              </div>
            </div>
            {myLeads.length === 0 ? (
              <p className="muted-text">Todavía no enviaste consultas.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                {myLeads.map((l) => (
                  <div key={l.id} style={{ padding: 12, borderBottom: '1px solid #edf1f4' }}>
                    <b>{l.propertyTitle}</b> · <span className="status-pill">{l.stage}</span>
                    <p style={{ margin: '6px 0 0' }}>{l.message}</p>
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
