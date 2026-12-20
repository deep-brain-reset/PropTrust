import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Home,
  ImagePlus,
  Loader2,
  Lock,
  Save,
  Sparkles,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { applySeo } from '../lib/seo'
import { requestAiInconsistencyCheck, requestAiPropertyCopy, type AiInconsistencyFlag } from '../services/ai'
import { createPropertyWithImages } from '../services/properties'
import type { PropertyOperation, PropertyRecord } from '../types/domain'

const initial = {
  title: '',
  description: '',
  operation: 'sale' as PropertyOperation,
  currency: 'USD' as 'USD' | 'ARS',
  price: '',
  neighborhood: '',
  publicZoneLabel: '',
  city: 'CABA',
  exactAddress: '',
  floorUnit: '',
  ownerPhone: '',
  privateNotes: '',
  rooms: '2',
  bedrooms: '1',
  bathrooms: '1',
  areaM2: '',
  expenses: '',
  propertyType: 'Departamento',
  amenities: 'Balcón, Luminoso',
  acceptsAgencyProposals: true,
}

export function PublishPropertyPage() {
  const { user, profile, firebaseConfigured } = useAuth()
  const [form, setForm] = useState(initial)
  const [images, setImages] = useState<File[]>([])
  const [status, setStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [aiBusy, setAiBusy] = useState<'copy' | 'check' | ''>('')
  const [aiNote, setAiNote] = useState('')
  const [flags, setFlags] = useState<AiInconsistencyFlag[]>([])

  useEffect(
    () =>
      applySeo({
        title: 'Publicar propiedad gratis | PropTrust',
        description: 'Publicá tu propiedad con dirección exacta privada y asistente IA editable.',
        canonicalPath: '/publicar',
        noIndex: true,
      }),
    [],
  )

  const canSubmit = useMemo(
    () => Boolean(form.title.trim().length >= 5 && Number(form.price) > 0 && form.neighborhood.trim().length >= 2 && Number(form.areaM2) >= 8),
    [form],
  )
  const set = (key: keyof typeof initial, value: string | boolean) => setForm((prev) => ({ ...prev, [key]: value }))

  async function handleAiDraft() {
    if (!form.neighborhood || !form.price || !form.areaM2) {
      setStatus('error')
      setMessage('Completá barrio, precio y superficie m² para que la IA sugiera un borrador editable.')
      return
    }
    setAiBusy('copy')
    setAiNote('')
    setMessage('')
    try {
      const res = await requestAiPropertyCopy({
        propertyType: form.propertyType,
        operation: form.operation,
        neighborhood: form.neighborhood.trim(),
        city: form.city.trim() || 'CABA',
        rooms: Number(form.rooms) || 1,
        bedrooms: Number(form.bedrooms) || 0,
        bathrooms: Number(form.bathrooms) || 1,
        areaM2: Number(form.areaM2) || 20,
        currency: form.currency,
        price: Number(form.price) || 1,
        expenses: form.expenses ? Number(form.expenses) : undefined,
        amenities: form.amenities.split(',').map((a) => a.trim()).filter(Boolean),
        notes: form.description.trim() || undefined,
      })
      setForm((prev) => ({
        ...prev,
        title: res.suggestedTitle,
        description: res.suggestedDescription,
      }))
      setFlags(res.inconsistencies)
      setAiNote(
        `${res.disclaimer} (Modo: ${res.providerMode} · Cuota mensual usada: ${res.quota.used}/${res.quota.limit})`,
      )
    } catch (err) {
      setStatus('error')
      setMessage(err instanceof Error ? err.message : 'No se pudo generar el borrador con IA.')
    } finally {
      setAiBusy('')
    }
  }

  async function handleInconsistencyCheck() {
    setAiBusy('check')
    try {
      const res = await requestAiInconsistencyCheck({
        title: form.title,
        description: form.description,
        operation: form.operation,
        currency: form.currency,
        price: Number(form.price) || 0,
        areaM2: Number(form.areaM2) || 0,
        rooms: Number(form.rooms) || 0,
        bedrooms: Number(form.bedrooms) || 0,
        bathrooms: Number(form.bathrooms) || 0,
        expenses: form.expenses ? Number(form.expenses) : undefined,
        neighborhood: form.neighborhood,
      })
      setFlags(res.flags)
      if (res.flags.length === 0) {
        setAiNote('Sin inconsistencias detectadas en los datos ingresados.')
      }
    } catch (err) {
      setStatus('error')
      setMessage(err instanceof Error ? err.message : 'No se pudo ejecutar el control de inconsistencias.')
    } finally {
      setAiBusy('')
    }
  }

  async function submit(publish: boolean) {
    if (!canSubmit) {
      setStatus('error')
      setMessage('Completá título (mín. 5 caracteres), precio > 0, barrio y superficie (>= 8 m²).')
      return
    }

    if (!firebaseConfigured) {
      setStatus('success')
      setMessage(
        `Demo validada con ${images.length} imagen${images.length === 1 ? '' : 'es'}. La dirección exacta se guarda exclusivamente en propertyPrivate.`,
      )
      return
    }

    if (!user) return

    setStatus('saving')
    setMessage('')
    try {
      const record: PropertyRecord = {
        ownerId: user.uid,
        agencyId: profile?.agencyId ?? null,
        title: form.title.trim(),
        description: form.description.trim(),
        operation: form.operation,
        status: publish ? 'published' : 'draft',
        currency: form.currency,
        price: Number(form.price),
        neighborhood: form.neighborhood.trim(),
        city: form.city.trim(),
        publicZoneLabel: form.publicZoneLabel.trim() || `${form.neighborhood.trim()}, ${form.city.trim()}`,
        rooms: Math.round(Number(form.rooms)),
        bedrooms: Math.round(Number(form.bedrooms)),
        bathrooms: Math.round(Number(form.bathrooms)),
        areaM2: Number(form.areaM2),
        expenses: form.expenses ? Number(form.expenses) : undefined,
        propertyType: form.propertyType,
        amenities: form.amenities.split(',').map((a) => a.trim()).filter(Boolean).slice(0, 30),
        acceptsAgencyProposals: form.acceptsAgencyProposals,
        imageUrls: [],
        propertyScore: null,
      }
      const id = await createPropertyWithImages(record, images, {
        exactAddress: form.exactAddress.trim(),
        floorUnit: form.floorUnit.trim(),
        ownerPhone: form.ownerPhone.trim(),
        ownerEmail: user.email || undefined,
        privateNotes: form.privateNotes.trim(),
      })
      setStatus('success')
      setMessage(
        `Propiedad ${publish ? 'publicada' : 'guardada como borrador privado'} · ID ${id}. Dirección exacta resguardada en colección privada.`,
      )
      setForm(initial)
      setImages([])
      setFlags([])
    } catch (err) {
      setStatus('error')
      setMessage(err instanceof Error ? err.message : 'No se pudo guardar la propiedad.')
    }
  }

  return (
    <div className="page-shell">
      <div className="page-topbar">
        <Link to="/panel" className="text-link">
          <ArrowLeft size={16} />
          Panel
        </Link>
        <span className="eyebrow">PUBLICACIÓN</span>
      </div>

      <div className="form-layout">
        <section className="panel form-panel">
          <div className="panel-title">
            <div className="icon-box">
              <Home size={20} />
            </div>
            <div>
              <h1>Publicar propiedad</h1>
              <p>
                Separamos los datos públicos de la ficha de los datos privados (dirección exacta, piso y notas), que
                nunca quedan visibles al público.
              </p>
            </div>
          </div>

          <div className="form-grid">
            <label className="span-2">
              Título público
              <input
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
                placeholder="Ej. Departamento luminoso 3 amb. con balcón en Palermo"
              />
            </label>
            <label>
              Operación
              <select value={form.operation} onChange={(e) => set('operation', e.target.value as PropertyOperation)}>
                <option value="sale">Venta</option>
                <option value="rent">Alquiler</option>
                <option value="temporary">Temporario</option>
              </select>
            </label>
            <label>
              Tipo
              <select value={form.propertyType} onChange={(e) => set('propertyType', e.target.value)}>
                <option>Departamento</option>
                <option>PH</option>
                <option>Casa</option>
                <option>Local</option>
                <option>Oficina</option>
                <option>Terreno</option>
              </select>
            </label>
            <label>
              Moneda
              <select value={form.currency} onChange={(e) => set('currency', e.target.value as 'USD' | 'ARS')}>
                <option>USD</option>
                <option>ARS</option>
              </select>
            </label>
            <label>
              Precio
              <input type="number" min="1" value={form.price} onChange={(e) => set('price', e.target.value)} />
            </label>
            <label>
              Barrio (público)
              <input
                value={form.neighborhood}
                onChange={(e) => set('neighborhood', e.target.value)}
                placeholder="Palermo"
              />
            </label>
            <label>
              Ciudad (pública)
              <input value={form.city} onChange={(e) => set('city', e.target.value)} />
            </label>
            <label className="span-2">
              Zona aproximada visible en la ficha <small>Opcional · nunca pongas altura exacta aquí</small>
              <input
                value={form.publicZoneLabel}
                onChange={(e) => set('publicZoneLabel', e.target.value)}
                placeholder="Ej. Palermo Soho, cerca de Plaza Armenia"
              />
            </label>
            <label>
              Ambientes
              <input type="number" min="1" value={form.rooms} onChange={(e) => set('rooms', e.target.value)} />
            </label>
            <label>
              Dormitorios
              <input type="number" min="0" value={form.bedrooms} onChange={(e) => set('bedrooms', e.target.value)} />
            </label>
            <label>
              Baños
              <input type="number" min="0" value={form.bathrooms} onChange={(e) => set('bathrooms', e.target.value)} />
            </label>
            <label>
              Superficie total m²
              <input type="number" min="8" value={form.areaM2} onChange={(e) => set('areaM2', e.target.value)} />
            </label>
            <label>
              Expensas estimadas (ARS)
              <input type="number" min="0" value={form.expenses} onChange={(e) => set('expenses', e.target.value)} />
            </label>
            <label>
              Amenities <small>Separados por coma</small>
              <input value={form.amenities} onChange={(e) => set('amenities', e.target.value)} />
            </label>

            <div className="span-2" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="ghost"
                disabled={Boolean(aiBusy) || !firebaseConfigured}
                onClick={handleAiDraft}
              >
                {aiBusy === 'copy' ? <Loader2 className="spin" size={16} /> : <Sparkles size={16} />}
                Redactar borrador editable con IA
              </button>
              <button
                type="button"
                className="ghost"
                disabled={Boolean(aiBusy) || !firebaseConfigured}
                onClick={handleInconsistencyCheck}
              >
                {aiBusy === 'check' ? <Loader2 className="spin" size={16} /> : <AlertTriangle size={16} />}
                Detectar inconsistencias
              </button>
            </div>

            {aiNote && <div className="notice span-2">{aiNote}</div>}
            {flags.length > 0 && (
              <div className="notice warning span-2">
                <b>Revisión de consistencia ({flags.length})</b>
                {flags.map((f, i) => (
                  <p key={`${f.field}-${i}`} style={{ margin: '4px 0 0' }}>
                    • {f.message}
                  </p>
                ))}
              </div>
            )}

            <label className="span-2">
              Descripción pública (editable)
              <textarea
                rows={7}
                value={form.description}
                onChange={(e) => set('description', e.target.value)}
                placeholder="Describí la propiedad sin datos de contacto ni afirmaciones no verificables."
              />
            </label>

            <fieldset
              className="span-2"
              style={{
                border: '1px solid #d9e3e8',
                borderRadius: 14,
                padding: 16,
                background: '#f8fbfc',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 14,
              }}
            >
              <legend style={{ fontWeight: 800, color: '#0e3a5d', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Lock size={15} /> Datos privados (solo visibles para vos y tu agencia/admin)
              </legend>
              <label className="span-2">
                Dirección exacta (calle y altura)
                <input
                  autoComplete="street-address"
                  value={form.exactAddress}
                  onChange={(e) => set('exactAddress', e.target.value)}
                  placeholder="Ej. Av. Santa Fe 3450"
                />
              </label>
              <label>
                Piso / Depto
                <input value={form.floorUnit} onChange={(e) => set('floorUnit', e.target.value)} placeholder="4° B" />
              </label>
              <label>
                Teléfono privado de contacto
                <input
                  type="tel"
                  autoComplete="tel"
                  value={form.ownerPhone}
                  onChange={(e) => set('ownerPhone', e.target.value)}
                  placeholder="+54 9 11 ..."
                />
              </label>
              <label className="span-2">
                Notas internas privadas
                <textarea
                  rows={2}
                  value={form.privateNotes}
                  onChange={(e) => set('privateNotes', e.target.value)}
                  placeholder="Horarios de llave, referencia interna, etc."
                />
              </label>
            </fieldset>

            <label className="span-2 upload-field">
              <span>
                <ImagePlus size={18} />
                Fotos <small>JPG/PNG/WebP/AVIF · máx 10 MB c/u · borradores se guardan en Storage privado</small>
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                multiple
                onChange={(e) => setImages(Array.from(e.target.files || []).slice(0, 20))}
              />
              {images.length > 0 && (
                <small>
                  {images.length} archivo{images.length === 1 ? '' : 's'} seleccionado
                  {images.length === 1 ? '' : 's'}
                </small>
              )}
            </label>
          </div>

          <label className="check-row">
            <input
              type="checkbox"
              checked={form.acceptsAgencyProposals}
              onChange={(e) => set('acceptsAgencyProposals', e.target.checked)}
            />
            <span>
              <b>Quiero recibir propuestas de inmobiliarias y corredores</b>
              <small>Habilita el marketplace inverso para esta propiedad.</small>
            </span>
          </label>

          {message && (
            <div className={`notice ${status === 'error' ? 'error' : 'success'}`} role="status" aria-live="polite">
              {status === 'success' && <CheckCircle2 size={17} />} {message}
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="ghost" disabled={status === 'saving'} onClick={() => submit(false)}>
              <Save size={17} />
              Guardar borrador privado
            </button>
            <button
              type="button"
              className="primary"
              disabled={status === 'saving' || !canSubmit}
              onClick={() => submit(true)}
            >
              {status === 'saving' ? <Loader2 className="spin" size={17} /> : <CheckCircle2 size={17} />}
              Publicar
            </button>
          </div>
        </section>

        <aside className="panel side-panel">
          <span className="eyebrow">PRIVACIDAD Y CALIDAD</span>
          <h3>Antes de publicar</h3>
          <ul className="clean-list">
            <li>Dirección exacta separada en colección privada</li>
            <li>Fotos de borrador nunca accesibles públicamente</li>
            <li>Asistente IA siempre editable y con límite de cuota</li>
            <li>No prometer “verificado” sin evidencia</li>
          </ul>
          <div className="notice">
            Property Score se calcula por servidor a partir de señales objetivas y no puede ser alterado desde el
            navegador.
          </div>
        </aside>
      </div>
    </div>
  )
}
