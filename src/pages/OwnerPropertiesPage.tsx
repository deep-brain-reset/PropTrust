import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, Eye, Loader2, Lock, PauseCircle, PlayCircle, SquarePen, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import {
  getPropertyPrivate,
  listOwnerProperties,
  setOwnerPropertyStatus,
  updateOwnerProperty,
} from '../services/properties'
import type { PropertyRecord, PropertyStatus } from '../types/domain'

const demoRows: PropertyRecord[] = [
  {
    id: 'demo-owner-1',
    ownerId: 'demo-owner',
    title: 'Departamento demo del propietario',
    description: 'Publicación ficticia para validar gestión de cartera.',
    operation: 'sale',
    status: 'published',
    currency: 'USD',
    price: 120000,
    neighborhood: 'Caballito',
    city: 'CABA',
    rooms: 3,
    bedrooms: 2,
    bathrooms: 1,
    areaM2: 61,
    expenses: 85000,
    propertyType: 'Departamento',
    amenities: ['Balcón'],
    acceptsAgencyProposals: true,
    imageUrls: [],
    propertyScore: null,
  },
]

const labels: Record<PropertyStatus, string> = {
  draft: 'Borrador',
  published: 'Publicada',
  paused: 'Pausada',
  reserved: 'Reservada',
  closed: 'Cerrada',
}

export function OwnerPropertiesPage() {
  const { user, profile, firebaseConfigured } = useAuth()
  const ownerId = user?.uid || 'demo-owner'
  const role = profile?.role || (firebaseConfigured ? 'BUYER' : 'DEMO')
  const allowed = role === 'OWNER' || role === 'AGENT' || role === 'AGENCY' || role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'DEMO'
  const [rows, setRows] = useState<PropertyRecord[]>(firebaseConfigured ? [] : demoRows)
  const [loading, setLoading] = useState(firebaseConfigured)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const [editing, setEditing] = useState<PropertyRecord | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editPrice, setEditPrice] = useState('')
  const [editExpenses, setEditExpenses] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editExactAddress, setEditExactAddress] = useState('')
  const [editPrivateNotes, setEditPrivateNotes] = useState('')
  const [editAcceptsProposals, setEditAcceptsProposals] = useState(true)

  useEffect(
    () =>
      applySeo({
        title: 'Mis propiedades | PropTrust',
        description: 'Gestión de cartera propia.',
        canonicalPath: '/mis-propiedades',
        noIndex: true,
      }),
    [],
  )

  useEffect(() => {
    if (!firebaseConfigured || !user) return
    listOwnerProperties(user.uid)
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : 'No se pudieron cargar tus propiedades.'))
      .finally(() => setLoading(false))
  }, [firebaseConfigured, user])

  async function changeStatus(row: PropertyRecord, status: PropertyStatus) {
    if (!row.id) return
    setBusy(row.id)
    setError('')
    setNotice('')
    try {
      if (firebaseConfigured) await setOwnerPropertyStatus(row.id, ownerId, status)
      setRows((prev) => prev.map((p) => (p.id === row.id ? { ...p, status } : p)))
      setNotice(`Publicación actualizada a: ${labels[status]}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la publicación.')
    } finally {
      setBusy('')
    }
  }

  async function openEditModal(row: PropertyRecord) {
    setEditing(row)
    setEditTitle(row.title)
    setEditPrice(String(row.price))
    setEditExpenses(row.expenses != null ? String(row.expenses) : '')
    setEditDesc(row.description)
    setEditAcceptsProposals(row.acceptsAgencyProposals)
    setEditExactAddress('')
    setEditPrivateNotes('')
    dialogRef.current?.showModal()
    if (firebaseConfigured && row.id) {
      const priv = await getPropertyPrivate(row.id).catch(() => null)
      if (priv) {
        setEditExactAddress(priv.exactAddress || '')
        setEditPrivateNotes(priv.privateNotes || '')
      }
    }
  }

  function closeModal() {
    dialogRef.current?.close()
    setEditing(null)
  }

  async function saveEdit() {
    if (!editing?.id) return
    const price = Number(editPrice)
    if (editTitle.trim().length < 5 || !Number.isFinite(price) || price <= 0) {
      setError('Título (mín. 5 caracteres) y precio deben ser válidos.')
      return
    }
    setBusy(editing.id)
    setError('')
    setNotice('')
    try {
      if (firebaseConfigured) {
        await updateOwnerProperty(
          editing.id,
          ownerId,
          {
            title: editTitle.trim(),
            price,
            description: editDesc.trim(),
            expenses: editExpenses ? Number(editExpenses) : undefined,
            acceptsAgencyProposals: editAcceptsProposals,
          },
          {
            exactAddress: editExactAddress.trim(),
            privateNotes: editPrivateNotes.trim(),
          },
        )
      }
      setRows((prev) =>
        prev.map((p) =>
          p.id === editing.id
            ? {
                ...p,
                title: editTitle.trim(),
                price,
                description: editDesc.trim(),
                acceptsAgencyProposals: editAcceptsProposals,
              }
            : p,
        ),
      )
      setNotice('Cambios públicos y privados guardados correctamente.')
      closeModal()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron guardar los cambios.')
    } finally {
      setBusy('')
    }
  }

  if (!allowed) {
    return (
      <div className="page-shell">
        <div className="panel access-panel">
          <h1>Acceso restringido</h1>
          <p>La gestión de cartera está disponible para propietarios, profesionales y administradores.</p>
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
        <Link to="/panel" className="text-link">
          <ArrowLeft size={16} />
          Panel
        </Link>
        <span className="eyebrow">MI CARTERA</span>
      </div>
      <div className="catalog-head">
        <div>
          <h1>Mis propiedades</h1>
          <p>Editá datos públicos y dirección privada, y controlá el ciclo de vida de cada publicación.</p>
        </div>
        <Link className="primary" to="/publicar">
          Nueva propiedad
        </Link>
      </div>
      {!firebaseConfigured && <div className="notice warning">Modo demo: los cambios sólo se reflejan localmente.</div>}
      {error && <div className="notice error">{error}</div>}
      {notice && (
        <div className="notice success">
          <CheckCircle2 size={17} />
          {notice}
        </div>
      )}
      {loading && (
        <div className="catalog-empty">
          <Loader2 className="spin" />
          Cargando cartera…
        </div>
      )}
      {!loading && (
        <div className="professionals-grid">
          {rows.map((row) => (
            <article className="panel professional-card" key={row.id}>
              <span className="eyebrow">{labels[row.status]}</span>
              <h2>{row.title}</h2>
              <p>
                {row.neighborhood}, {row.city}
              </p>
              <strong className="detail-price">
                {row.currency} {row.price.toLocaleString('es-AR')}
              </strong>
              <p>{row.acceptsAgencyProposals ? 'Acepta propuestas profesionales' : 'Sin propuestas profesionales'}</p>
              <div className="header-actions" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="ghost" onClick={() => openEditModal(row)} disabled={busy === row.id}>
                  <SquarePen size={16} />
                  Editar
                </button>
                {row.status === 'published' ? (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => changeStatus(row, 'paused')}
                    disabled={busy === row.id}
                  >
                    <PauseCircle size={16} />
                    Pausar
                  </button>
                ) : row.status !== 'closed' ? (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => changeStatus(row, 'published')}
                    disabled={busy === row.id}
                  >
                    <PlayCircle size={16} />
                    Publicar
                  </button>
                ) : null}
                {row.status !== 'closed' && (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => changeStatus(row, 'closed')}
                    disabled={busy === row.id}
                  >
                    <XCircle size={16} />
                    Cerrar
                  </button>
                )}
                {row.status === 'published' && (
                  <Link className="text-link" to={`/propiedad/${row.id}`}>
                    <Eye size={16} />
                    Ver aviso
                  </Link>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      {!loading && rows.length === 0 && <div className="catalog-empty">Todavía no publicaste propiedades.</div>}

      <dialog
        ref={dialogRef}
        className="panel form-panel"
        style={{ width: 'min(94vw, 620px)', border: '1px solid #d8e2e8', borderRadius: 20 }}
      >
        {editing && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0 }}>Editar propiedad</h2>
              <button type="button" className="ghost compact" onClick={closeModal}>
                Cerrar
              </button>
            </div>
            <label>
              Título público
              <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </label>
            <div className="form-grid">
              <label>
                Precio ({editing.currency})
                <input type="number" min="1" value={editPrice} onChange={(e) => setEditPrice(e.target.value)} />
              </label>
              <label>
                Expensas (ARS)
                <input type="number" min="0" value={editExpenses} onChange={(e) => setEditExpenses(e.target.value)} />
              </label>
            </div>
            <label>
              Descripción pública
              <textarea rows={4} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
            </label>
            <label>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Lock size={14} /> Dirección exacta (privada)
              </span>
              <input value={editExactAddress} onChange={(e) => setEditExactAddress(e.target.value)} />
            </label>
            <label>
              Notas internas privadas
              <textarea rows={2} value={editPrivateNotes} onChange={(e) => setEditPrivateNotes(e.target.value)} />
            </label>
            <label className="check-row" style={{ marginTop: 0 }}>
              <input
                type="checkbox"
                checked={editAcceptsProposals}
                onChange={(e) => setEditAcceptsProposals(e.target.checked)}
              />
              <span>Aceptar propuestas de corredores e inmobiliarias</span>
            </label>
            <div className="form-actions">
              <button type="button" className="ghost" onClick={closeModal}>
                Cancelar
              </button>
              <button type="button" className="primary" disabled={Boolean(busy)} onClick={saveEdit}>
                Guardar cambios
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  )
}
