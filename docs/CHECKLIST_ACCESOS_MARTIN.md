# Checklist de Accesos Personales de Martín — PropTrust

**Titularidad económica:** 100% Martín (único beneficiario comercial, fiscal y financiero).
**Rol de Marcelo:** Colaborador técnico revocable únicamente donde Martín lo autorice, **sin acceso a cuentas bancarias, Mercado Pago, retiros ni facturación**.
**Regla de seguridad:** Nunca usar cuentas personales de Marcelo, de su padre ni de Deep Brain Reset, ni modificar la familia Google.

---

## 1. GitHub (Código fuente)
- [ ] Crear cuenta personal de GitHub de Martín (con 2FA/autenticación en dos pasos activada) y opcionalmente una organización propia (ej. `proptrust-ar`) donde Martín sea único **Owner**.
- [ ] Recibir la transferencia (o copia/mirror autorizado) **únicamente** del repositorio `PropTrust`.
- [ ] Si desea soporte técnico de Marcelo, invitarlo únicamente como colaborador **Write / Maintain** (revocable en 1 clic desde *Settings → Collaborators*).

## 2. Dominio propio
- [ ] Registrar el dominio definitivo **a nombre y CUIT de Martín** (ej. `.com.ar` en NIC Argentina con Clave Fiscal ARCA, o `.com` en registrador propio de Martín).
- [ ] Confirmar que el correo administrativo del registrador pertenece exclusivamente a Martín y tiene 2FA activo.
- [ ] **Acceso para Marcelo:** Ninguno (0 acceso).

## 3. Cloudflare (Frontend SPA en Pages y DNS)
- [ ] Crear cuenta gratuita propia de Martín en `cloudflare.com` (con 2FA).
- [ ] Agregar la zona DNS del dominio de PropTrust dentro de la cuenta de Martín (sin tocar DNS hasta aprobar el lanzamiento).
- [ ] Crear el proyecto **Cloudflare Pages** `proptrust` conectado al repositorio de Martín (`npm run build`, salida `dist`, Node 22; sin `public/_redirects`).
- [ ] Configurar correo sobre dominio propio (ej. `hola@...`, `privacidad@...`, `facturacion@...`).
- [ ] **Acceso para Marcelo (opcional):** Solo rol acotado de desarrollo/Pages si Martín lo autoriza; nunca Super Admin ni titularidad de cuenta.

## 4. Google Cloud / Firebase (Auth, Firestore y Storage)
- [ ] Crear proyecto Firebase/GCP propio desde una cuenta Google exclusiva de Martín (sin tocar la familia Google ni la cuenta de Marcelo).
- [ ] Mantener inicialmente en plan **Spark (US$0)** durante validación; **no habilitar Blaze** ni servicios pagos hasta aprobación expresa de Martín con alertas y tope de presupuesto configurados.
- [ ] Habilitar Authentication (Email/Password y Google), Firestore y Storage.
- [ ] Desplegar `firestore.rules`, `firestore.indexes.json` y `storage.rules` verificando que el proyecto destino sea el de Martín.
- [ ] Habilitar su cuenta Super Admin ejecutando `node scripts/bootstrap-super-admin.mjs --email <email-de-martin>`.
- [ ] **Acceso para Marcelo (opcional):** Rol técnico revocable (`Firebase Develop Admin` / `Editor` acotado al proyecto), **sin** `Owner` ni `Billing Account Admin`.

## 5. Mercado Pago (Cobros recurrentes ARS y Checkout Pro)
- [ ] Usar o abrir cuenta vendedora de Mercado Pago **exclusivamente a nombre y CUIT de Martín**.
- [ ] Completar verificación de identidad (KYC) y configurar plazos de acreditación deseados.
- [ ] Crear la aplicación PropTrust en el panel de desarrolladores de **esa** cuenta de Martín.
- [ ] Probar primero en `MP_MODE=sandbox` con credenciales de prueba de Martín; pasar a `MP_MODE=live` únicamente cuando los precios definitivos en ARS estén aprobados por Martín y el webhook HMAC-SHA256 esté registrado y probado.
- [ ] **Acceso para Marcelo:** **NINGUNO (0 acceso)** a credenciales productivas, panel de cobros ni retiros.

## 6. Cuenta bancaria propia y encuadre fiscal (ARCA / AGIP / AAIP)
- [ ] Vincular CBU/Alias de cuenta bancaria **propia de Martín** como cuenta de retiro en Mercado Pago.
- [ ] Confirmar con contador el alta fiscal (Monotributo Unificado CABA o Responsable Inscripto) y punto de venta de facturación electrónica en ARCA (usando la exportación CSV de `/admin/ingresos`).
- [ ] Aprobar precios finales en ARS (los valores actuales en código son **provisionales**).
- [ ] Validar términos y privacidad con abogado local e inscribir la base de datos ante la AAIP (Ley 25.326).
