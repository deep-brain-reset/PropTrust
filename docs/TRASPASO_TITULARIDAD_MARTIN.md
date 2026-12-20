# Plan de Traspaso de Titularidad — PropTrust (100% para Martín)

**Principio rector:** Marcelo desarrolla y entrega PropTrust como regalo a Martín. Martín recibe el **100% de la titularidad comercial, los ingresos y los beneficios económicos** de PropTrust, sin participación económica ni regalías de Marcelo, de su padre ni de Deep Brain Reset.

**Reglas no negociables del traspaso:**
- **Nunca** transferir cuentas personales completas de Marcelo ni modificar su Google Family.
- **Nunca** operar cobros, facturación, dominio ni identidades fiscales de PropTrust con cuentas de Marcelo, de su padre o de Deep Brain Reset.
- **Nunca** ejecutar transferencias de titularidad, eliminaciones ni cambios de DNS sin aprobación previa expresa de Martín y Marcelo.
- Cualquier acceso de Marcelo posterior a la entrega debe ser de **colaboración técnica revocable**, con privilegio mínimo y **sin acceso a dinero, retiros, cuentas bancarias ni paneles fiscales de Mercado Pago**.

---

## 1. Inventario Actual Verificado (al 20/12/2026)

| Recurso | Estado actual verificado | Titular actual | Acción requerida para traspaso |
|---|---|---|---|
| **Repositorio GitHub** | `deep-brain-reset/PropTrust` (público, `main` en `2c9bba4`; PR #11 abierto, PR #12 borrador, nueva rama `feat/proptrust-production-readiness`) | `deep-brain-reset` (Marcelo) | Crear organización o cuenta GitHub propia de Martín y transferir únicamente el repo `PropTrust` (o migrar mirror + archivar origen). Invitar a Marcelo solo como colaborador `Write` (no `Owner`), revocable en 1 clic. |
| **Cloudflare (Frontend)** | Cuenta `Willabovefear@gmail.com's Account` (`409f034aae4b1d0ea79725a835e04bda`): existe Worker placeholder `proptrust` (modificado 2026-12-08) y proyecto Pages de preview `proptrust.pages.dev` documentado en PR #12. **No existe zona DNS/dominio de PropTrust en Cloudflare.** | Marcelo (`willabovefear@gmail.com`) | **No transferir la cuenta de Cloudflare.** Martín crea su propia cuenta gratuita en Cloudflare (`cloudflare.com`), crea el proyecto **Cloudflare Pages** `proptrust` conectado al repo de Martín y adjunta allí su dominio. El Worker placeholder en la cuenta de Marcelo queda sin uso (solo eliminar tras confirmación). |
| **Dominio público** | Sin dominio propio configurado (`VITE_PUBLIC_SITE_URL` vacío; no aparece en Cloudflare Zones). | Ninguno aún | Martín registra a su nombre/CUIT el dominio definitivo (ej. `proptrust.com.ar` vía NIC Argentina con Clave Fiscal ARCA, o `.com`/`.ar` en Cloudflare Registrar / NIC.ar). |
| **Google Cloud / Firebase** | Sin proyecto Firebase de producción conectado en `.env` (solo `.env.example` y emulador `demo-proptrust`). | Ninguno aún | Martín crea su propio proyecto Firebase/GCP desde su cuenta Google personal o corporativa de PropTrust (nunca en la cuenta ni Google Family de Marcelo). Otorga a Marcelo rol técnico revocable (`Editor` de desarrollo o `Firebase Develop Admin`, **sin** `Billing Account Admin` ni `Owner`). |
| **Correo corporativo / transaccional** | Sin correo configurado. | Ninguno aún | Martín configura correo propio sobre su dominio (ej. `hola@proptrust.com.ar`, `soporte@proptrust.com.ar`, `privacidad@proptrust.com.ar` vía Cloudflare Email Routing gratuito + Gmail propio o Zoho/Google Workspace de Martín). |
| **Mercado Pago (Cobros)** | Sin credenciales reales configuradas (solo modo `sandbox`/`mock` en backend). | Ninguno aún | Martín crea la aplicación de desarrollador **exclusivamente desde su propia cuenta de Mercado Pago**, vinculada a su identidad fiscal (CUIT) y a su cuenta bancaria/CBU de retiro. **Marcelo no debe tener acceso a la cuenta de Mercado Pago ni a sus retiros.** |
| **Analítica y monitoreo** | Sin Google Analytics / Plausible / Sentry configurado aún. | Ninguno aún | Martín crea su propia propiedad de analítica (ej. Cloudflare Web Analytics gratuito en su cuenta o GA4 propio) y carga el ID en variables de entorno. |
| **API Gemini (IA)** | Opcional (`GEMINI_API_KEY` vacía; funciona con fallback local determinista a US$0). | Ninguno aún | Si Martín activa Gemini en producción, genera la API key desde su propio Google AI Studio / GCP con cuota y presupuesto tope configurado por él. |

---

## 2. Secuencia Exacta de Altas e Invitaciones (Solo PropTrust)

### Paso A — Respaldo previo (antes de cualquier movimiento)
1. Descargar bundle completo de Git (`git bundle create proptrust-backup-YYYYMMDD.bundle --all`) y guardarlo en Google Drive propio de Martín.
2. Exportar variables de entorno de staging (sin secretos de otros proyectos de Marcelo).

### Paso B — Altas personales que debe realizar Martín
1. **Cuenta GitHub propia** (o Org `proptrust-ar` donde Martín es único `Owner`).
2. **Dominio propio** en NIC Argentina (`nic.ar`, requiere CUIT y Clave Fiscal de Martín) y/o Cloudflare Registrar.
3. **Cuenta Cloudflare propia** (plan Free, US$0/mes):
   - Agregar zona DNS del dominio de PropTrust.
   - Crear proyecto Cloudflare Pages `proptrust` apuntando al repo de Martín (`npm run build`, salida `dist`, Node 22).
4. **Proyecto Firebase / Google Cloud propio** (en cuenta Google exclusiva de Martín, inicialmente plan Spark US$0/mes):
   - Habilitar Firebase Authentication (Email/Password y Google).
   - Crear base Cloud Firestore (región `southamerica-east1` São Paulo o `us-central1` según latencia/costos).
   - Habilitar Firebase Storage.
   - Desplegar `firestore.rules`, `firestore.indexes.json` y `storage.rules`.
5. **Cuenta Mercado Pago vendedora propia** (titularidad 100% de Martín):
   - Completar validación de identidad (KYC) y alta de cuenta bancaria/CBU de retiro a nombre de Martín.
   - En [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel), crear la aplicación **PropTrust** para Suscripciones y Checkout Pro.
   - Configurar primero credenciales de **Prueba (Sandbox)** y, solo tras validar, credenciales de **Producción** (`MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET`).
6. **Correo corporativo** sobre el dominio de PropTrust (`hola@...`, `facturacion@...`, `privacidad@...`).

### Paso C — Acceso técnico revocable para Marcelo (si Martín lo autoriza)
| Servicio | Rol sugerido para Marcelo | Qué puede hacer | Qué NO puede hacer | Cómo lo revoca Martín |
|---|---|---|---|---|
| **GitHub** | `Write` / `Maintain` (nunca `Owner`) | Subir ramas, abrir PRs, corregir bugs | Transferir/borrar repo, cambiar billing | Settings → Collaborators → Remove |
| **Cloudflare** | Solo si se invita como miembro `Pages Admin` (opcional) | Ver logs de build de Pages | Cambiar titularidad, borrar cuenta, ver facturación | Manage Account → Members → Revoke |
| **Firebase / GCP** | `Firebase Develop Admin` / `Editor` acotado al proyecto `proptrust` | Desplegar reglas, revisar errores | Cambiar dueño de facturación, cerrar cuenta, acceder a otros proyectos | IAM → Quitar miembro |
| **Mercado Pago** | **NINGUNO (0 acceso)** | Ninguno | Ver saldos, retirar fondos, cambiar CBU, emitir reembolsos sin Martín | No otorgar nunca |
| **Dominio / NIC.ar** | **NINGUNO (0 acceso)** | Ninguno | Transferir dominio | No otorgar nunca |

---

## 3. Checklist de Rotación de Secretos y Cierre de Desarrollo
Antes de habilitar producción real:
- [ ] Generar un nuevo `MP_WEBHOOK_SECRET` en el panel de Mercado Pago de Martín y cargarlo únicamente en el gestor de secretos del backend de Martín.
- [ ] Generar un nuevo `SUPER_ADMIN_BOOTSTRAP_SECRET` aleatorio (≥ 32 bytes), ejecutar el bootstrap de la cuenta de Martín y **borrar** esa variable de entorno inmediatamente después.
- [ ] Verificar que ningún archivo `.env`, `serviceAccountKey.json` ni token esté versionado en Git.
- [ ] Confirmar que `VITE_FIREBASE_*` apunta exclusivamente al `projectId` creado por Martín.
- [ ] Confirmar que `MP_BENEFICIARY_LEGAL_NAME` tiene la razón social / nombre y CUIT de Martín.
- [ ] Retirar o desactivar el preview temporal `proptrust.pages.dev` y el Worker placeholder `proptrust` en la cuenta de Marcelo una vez que el sitio de Martín esté operativo (solo con aprobación previa).

---

## 4. Documentación Personal que Martín Debe Completar
1. **Datos fiscales ARCA:** CUIT activo, inscripción en Monotributo Unificado CABA (o Responsable Inscripto según facturación y asesoramiento contable), punto de venta electrónico habilitado para Factura C / B.
2. **Cuenta bancaria de retiro (CBU/Alias)** a nombre del mismo titular fiscal que figura en Mercado Pago.
3. **KYC de Mercado Pago** y configuración de plazo de acreditación de fondos (al instante vs 14/35 días para reducir comisión).
4. **Registro de dominio** en NIC Argentina (`nic.ar`) a nombre de Martín.
5. **Inscripción en el Registro Nacional de Bases de Datos Personales (AAIP — Ley 25.326)** antes del lanzamiento comercial masivo.
6. **Revisión final de Términos y Política de Privacidad** con su abogado local (insertando razón social/nombre completo, domicilio legal en CABA y CUIT de Martín).
