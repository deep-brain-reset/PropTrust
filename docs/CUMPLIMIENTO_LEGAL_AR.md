# Marco Legal, Privacidad y Cumplimiento Regulatorio — Argentina (CABA)

> **Importante:** Este documento sintetiza los controles técnicos implementados en PropTrust sobre fuentes oficiales argentinas, pero **no reemplaza el asesoramiento de un abogado y contador matriculados en Argentina**, que Martín debe consultar antes de activar cobros en producción.

---

## 1. Corretaje Inmobiliario vs. Plataforma Tecnológica (Ley 2340 CABA — CUCICBA)

- **Fuente oficial:** Ley 2340 de la Ciudad Autónoma de Buenos Aires y Colegio Único de Corredores Inmobiliarios de la Ciudad de Buenos Aires ([colegioinmobiliario.org.ar](https://colegioinmobiliario.org.ar/)).
- **Regla clave:** En CABA, la intermediación y corretaje inmobiliario solo puede ser ejercida por un **corredor público inmobiliario matriculado en CUCICBA**.
- **Cómo se posiciona PropTrust (implementado en código y textos legales):**
  1. PropTrust se declara expresamente como **plataforma tecnológica de software y marketplace**; no ofrece ni cobra honorarios de corretaje inmobiliario.
  2. La verificación de matrícula en `/admin/verificaciones` exige comprobación administrativa contra el padrón oficial antes de mostrar la insignia *Verificado*.
  3. No se procesan señas, alquileres, compraventas ni honorarios profesionales de terceros en el MVP.
  4. Si en el futuro Martín decidiera operar una unidad inmobiliaria propia ("PropTrust Inmobiliaria"), deberá incorporar un corredor responsable matriculado en CUCICBA y estructurar esa sociedad/actividad por separado.

---

## 2. Protección de Datos Personales (Ley 25.326 — AAIP)

- **Fuentes oficiales:** Ley 25.326 ([InfoLEG](https://servicios.infoleg.gob.ar/infolegInternet/anexos/60000-64999/64790/texact.htm)) y Agencia de Acceso a la Información Pública ([argentina.gob.ar/aaip/datospersonales](https://www.argentina.gob.ar/aaip/datospersonales)).
- **Controles técnicos implementados en esta versión:**
  - **Separación estricta de datos privados de inmuebles:** La dirección exacta (`exactAddress`), piso/unidad (`floorUnit`), teléfono privado (`ownerPhone`) y notas internas (`privateNotes`) ya **no** se guardan en `properties/{id}`; se almacenan exclusivamente en `propertyPrivate/{id}` accesible solo por el propietario, su agencia autorizada o administradores verificados.
  - **Protección de borradores y documentos:** Las imágenes de borradores se suben a `properties/drafts/{uid}/...` (privado) y las constancias de matrícula a `verifications/{uid}/...` (solo dueño y admin verificado).
  - **Consentimiento informado con marca de tiempo:** En `/registro`, el usuario debe aceptar explícitamente Términos y Política de Privacidad (`acceptedTermsAt`, `acceptedPrivacyAt`, `privacyVersion`).
  - **Cláusula AAIP y Derechos ARCO:** Publicada en `/legal/privacidad` indicando el derecho de acceso gratuito cada 6 meses, rectificación y supresión, y citando a la AAIP como Órgano de Control.
- **Trámite que debe completar Martín antes de lanzamiento masivo:**
  - Inscribir la base de datos de usuarios/clientes en el **Registro Nacional de Bases de Datos Personales** ante la AAIP (trámite TAD con CUIT de Martín) y definir un correo oficial de atención de derechos ARCO (`privacidad@tu-dominio.com.ar`).

---

## 3. Defensa del Consumidor — Botón de Baja y Arrepentimiento (Ley 24.240)

- **Fuentes oficiales:** Ley 24.240 art. 10 ter y art. 34, Código Civil y Comercial art. 1110, y disposiciones vigentes de la Dirección Nacional de Defensa del Consumidor ([argentina.gob.ar/justicia/derechofacil/leysimple/boton-arrepentimiento](https://www.argentina.gob.ar/justicia/derechofacil/leysimple/boton-arrepentimiento)).
- **Controles implementados:**
  - Enlace visible en el pie de la página principal (`/legal/baja`: *"Botón de baja y arrepentimiento"*).
  - En `/mi-plan`, botones directos de **Botón de Baja** (`POST /api/billing/subscriptions/:id/cancel`) y **Arrepentimiento 10 días** (`POST /api/billing/arrepentimiento`), que cancelan la suscripción en Mercado Pago y entregan de inmediato un **código de comprobante** (`BAJA-...` / `ARREP-...`) registrado en `cancellationRequests` y `auditLogs`.
  - El **Programa Fundadores** nunca inscribe automáticamente al usuario en un débito recurrente al vencer los 90 días.

---

## 4. Requisitos Fiscales (ARCA ex-AFIP y AGIP CABA)

- **Fuentes oficiales:** [ARCA Monotributo](https://www.afip.gob.ar/monotributo/categorias.asp), Monotributo Unificado con CABA (vigente desde enero 2026) y [AGIP Ingresos Brutos](https://www.agip.gob.ar/impuestos/ingresos-brutos).
- **Controles implementados:**
  - Cada pago aprobado vía webhook genera automáticamente un registro en la colección `invoices` con `fiscalStatus: 'pending_arca_emission'` y razón social configurable (`MP_BENEFICIARY_LEGAL_NAME`).
  - Cada reembolso marca la factura correspondiente como `credit_note_needed` para emitir Nota de Crédito.
  - Botón **Exportar CSV ARCA** en `/admin/ingresos` para que Martín o su contador emitan los comprobantes electrónicos (Factura C si es Monotributista, o Factura A/B si es Responsable Inscripto) sin mezclar jamás CUIT ni cuentas de terceros.
