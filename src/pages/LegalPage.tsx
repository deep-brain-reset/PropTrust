import { useEffect } from 'react'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { applySeo } from '../lib/seo'

interface LegalPageProps {
  section: 'terminos' | 'privacidad' | 'baja'
}

export function LegalPage({ section }: LegalPageProps) {
  useEffect(() => {
    const meta =
      section === 'terminos'
        ? {
            title: 'Términos y Condiciones de Uso | PropTrust',
            description: 'Condiciones de uso de PropTrust como plataforma tecnológica inmobiliaria en Argentina.',
            canonicalPath: '/legal/terminos',
          }
        : section === 'privacidad'
          ? {
              title: 'Política de Privacidad (Ley 25.326) | PropTrust',
              description: 'Tratamiento de datos personales, separación de dirección exacta y derechos ARCO ante la AAIP.',
              canonicalPath: '/legal/privacidad',
            }
          : {
              title: 'Botón de Baja y Arrepentimiento (Ley 24.240) | PropTrust',
              description: 'Cancelación de suscripciones y derecho de arrepentimiento dentro de los 10 días corridos.',
              canonicalPath: '/legal/baja',
            }
    return applySeo(meta)
  }, [section])

  return (
    <div className="page-shell">
      <div className="page-topbar">
        <Link to="/" className="text-link">
          <ArrowLeft size={16} />
          Inicio
        </Link>
        <span className="eyebrow">MARCO LEGAL · ARGENTINA</span>
      </div>

      <article className="panel form-panel" style={{ maxWidth: 920, margin: '0 auto' }}>
        <div className="panel-title">
          <div className="icon-box">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1>
              {section === 'terminos'
                ? 'Términos y Condiciones de Uso'
                : section === 'privacidad'
                  ? 'Política de Privacidad y Protección de Datos (Ley 25.326)'
                  : 'Botón de Baja y Derecho de Arrepentimiento (Ley 24.240)'}
            </h1>
            <p>Versión operativa 2026-12-v1 · República Argentina (CABA). Revisar con asesor legal local antes de producción.</p>
          </div>
        </div>

        {section === 'terminos' && (
          <div className="detail-description" style={{ display: 'grid', gap: 14 }}>
            <h2>1. Naturaleza del servicio (Ley 2340 CABA / CUCICBA)</h2>
            <p>
              PropTrust es una plataforma tecnológica de software y marketplace inmobiliario operada exclusivamente por su
              titular comercial (Martín). <b>PropTrust no es una inmobiliaria ni ejerce intermediación o corretaje
              inmobiliario</b> en los términos de la Ley 2340 (CABA) y leyes provinciales concordantes. Toda operación de
              intermediación profesional publicada por corredores o inmobiliarias se realiza bajo la exclusiva
              responsabilidad del corredor matriculado habilitado en su jurisdicción.
            </p>
            <h2>2. Alcance de pagos en el MVP</h2>
            <p>
              PropTrust únicamente percibe suscripciones mensuales en ARS por uso de software (planes Agency Basic, Pro y
              Enterprise) y servicios puntuales de plataforma mediante Mercado Pago a nombre de su titular. PropTrust no
              intermedia, custodia ni procesa fondos de compraventa, reservas, señas, alquileres ni honorarios
              profesionales de terceros.
            </p>
            <h2>3. Programa Fundadores</h2>
            <p>
              El Programa Fundadores otorga a los primeros 50 profesionales/inmobiliarias elegibles 90 días sin comisión
              de plataforma. La inscripción es voluntaria, no solicita tarjeta ni activa renovaciones ni débitos
              automáticos al finalizar el plazo.
            </p>
            <h2>4. Asistencia con Inteligencia Artificial</h2>
            <p>
              Las herramientas de IA (redacción editable, control de inconsistencias y asistencia comercial) generan
              sugerencias que el usuario debe revisar y aprobar. PropTrust IA nunca certifica titularidad ni matrícula ni
              emite decisiones sobre elegibilidad de personas.
            </p>
          </div>
        )}

        {section === 'privacidad' && (
          <div className="detail-description" style={{ display: 'grid', gap: 14 }}>
            <h2>1. Protección de datos privados de inmuebles y documentos</h2>
            <p>
              La dirección exacta, piso/unidad, notas internas y datos privados del propietario se almacenan en una
              colección separada (<code>propertyPrivate</code>) accesible únicamente por el propietario, su agencia
              autorizada y administradores verificados. Las fotografías de borradores y los comprobantes de matrícula se
              almacenan en rutas privadas no indexables.
            </p>
            <h2>2. Derechos del titular de datos (Ley 25.326 — Derechos ARCO)</h2>
            <p>
              El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma
              gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto
              conforme lo establecido en el artículo 14, inciso 3 de la Ley Nº 25.326, así como solicitar su
              rectificación, actualización o supresión.
            </p>
            <h2>3. Autoridad de Aplicación (AAIP)</h2>
            <p>
              La <b>AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA (AAIP)</b>, en su carácter de Órgano de Control de la Ley
              Nº 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten
              afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos
              personales.
            </p>
          </div>
        )}

        {section === 'baja' && (
          <div className="detail-description" style={{ display: 'grid', gap: 14 }}>
            <h2>1. Botón de Baja (Art. 10 ter Ley 24.240)</h2>
            <p>
              Podés cancelar tu suscripción mensual en cualquier momento en un solo paso desde tu cuenta, sin penalidades
              ni retenciones. Al confirmar la baja, el sistema emite de forma inmediata un código identificatorio de baja
              (<code>BAJA-...</code>) y cancela el cobro recurrente en Mercado Pago.
            </p>
            <h2>2. Botón de Arrepentimiento (10 días corridos — Art. 34 Ley 24.240 y Art. 1110 CCyCN)</h2>
            <p>
              Si contrataste una suscripción o servicio digital a distancia, tenés derecho a revocar la aceptación dentro
              de los 10 días corridos desde la contratación, recibiendo tu código de gestión (<code>ARREP-...</code>) y
              la tramitación del reembolso correspondiente.
            </p>
            <div className="header-actions" style={{ marginTop: 12 }}>
              <Link className="primary" to="/mi-plan">
                Ir a Mi Plan para gestionar baja o arrepentimiento
              </Link>
              <Link className="ghost" to="/planes">
                Ver planes
              </Link>
            </div>
          </div>
        )}
      </article>
    </div>
  )
}
