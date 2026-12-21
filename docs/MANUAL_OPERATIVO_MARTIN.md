# Manual Operativo Simple para Martín — PropTrust

Este manual explica cómo administrar PropTrust día a día sin depender de conocimientos técnicos avanzados.

---

## 1. Activación Única de tu Cuenta Super Admin (Martín)

Por seguridad, nadie puede hacerse administrador desde la pantalla de registro público. Para habilitar tu cuenta:
1. Creá tu cuenta normal en `/registro` con tu correo personal/corporativo (ej. `martin@proptrust.com.ar`) y verificá tu email.
2. En la terminal con tus credenciales de proyecto Firebase (o emulador local), ejecutá:
   ```bash
   node scripts/bootstrap-super-admin.mjs --email martin@proptrust.com.ar
   ```
   *(Alternativa vía API: usar `POST /api/admin/bootstrap-super-admin` con el `SUPER_ADMIN_BOOTSTRAP_SECRET` de un solo uso y luego borrar esa variable de entorno).*
3. Cerrá sesión y volvé a ingresar: ahora verás **Super Admin** (`/admin`) e **Ingresos y Mercado Pago** (`/admin/ingresos`) en tu panel.

---

## 2. Rutina Semanal Recomendada (15 minutos)

1. **Verificación de matrículas (`/admin/verificaciones`):**
   - Abrí las solicitudes pendientes.
   - Revisá el documento privado adjunto haciendo clic en *Ver constancia*.
   - Corroborá nombre y matrícula en el padrón oficial de CUCICBA ([colegioinmobiliario.org.ar](https://colegioinmobiliario.org.ar/)) o colegio provincial correspondiente.
   - Aprobá solo si coincide; si falta documentación o no coincide, rechazá escribiendo un motivo claro.
2. **Operaciones verificadas (`/admin`):**
   - Si una inmobiliaria reportó una operación cerrada, verificá evidencia mínima y aprobá o rechazá. Al aprobar, el servidor recalcula automáticamente el **Trust Score** del profesional.
3. **Ingresos, conciliación y facturación (`/admin/ingresos`):**
   - Revisá tu **MRR activo**, pagos aprobados, fallidos y solicitudes de arrepentimiento.
   - Tocá **Conciliar Mercado Pago** una vez por semana (también vence automáticamente los cupos Fundadores de 90 días sin generar ningún cobro automático).
   - Tocá **Exportar CSV ARCA** para enviar el detalle mensual a tu contador o emitir tus Facturas electrónicas en ARCA.
   - Si debés devolver un cobro (ej. arrepentimiento dentro de 10 días), tocá **Reembolsar** junto al pago correspondiente.

---

## 3. Costos Mensuales Estimados (Referencia)

| Etapa | Infraestructura (Pages + Firebase + Backend) | Dominio (.com.ar / .com) | IA Gemini | Total fijo estimado |
|---|---|---|---|---:|
| **Validación / Sandbox (Hoy)** | US$0 / mes | US$0 (preview) | US$0 (fallback local) | **US$0 / mes** |
| **Lanzamiento real (0–50 cuentas)** | US$0–15 / mes *(Blaze o Worker Free)* | ~US$1–2 / mes (anual) | US$0–5 / mes *(tope diario activo)* | **US$1–22 / mes** |
| **Crecimiento (50–150 cuentas)** | US$25–55 / mes | ~US$2 / mes | US$5–15 / mes | **US$32–72 / mes** |

> **Regla de control de costos:** El asistente IA tiene doble tope obligatorio en servidor: cuota mensual por plan (`5` dueño / `30` Basic / `150` Pro / `500` Enterprise) + tope global diario (`AI_DAILY_MAX_CALLS`, por defecto `250` llamadas/día).

---

## 4. Checklist Exacto de Datos que Martín Debe Completar para Activar Cobros y Recibir PropTrust

### A. Identidad legal y fiscal (solo Martín)
- [ ] Nombre completo / Razón Social y CUIT para `MP_BENEFICIARY_LEGAL_NAME` y textos legales (`/legal/terminos`, `/legal/privacidad`).
- [ ] Domicilio legal en CABA y correo oficial de soporte y privacidad (`hola@...`, `privacidad@...`).
- [ ] Confirmación de precios finales en ARS (`Basic`, `Pro`, `Enterprise`) con su contador.
- [ ] Inscripción de base de datos en AAIP (Ley 25.326).

### B. Cuentas propias a crear por Martín
- [ ] Cuenta GitHub (o Org) donde recibir la transferencia del repositorio `PropTrust`.
- [ ] Dominio propio registrado a nombre de Martín (`VITE_PUBLIC_SITE_URL`).
- [ ] Cuenta Cloudflare propia con proyecto Pages `proptrust` y DNS apuntado (sin tocar DNS hasta aprobación).
- [ ] Proyecto Firebase/GCP propio de Martín (`VITE_FIREBASE_*` + despliegue de `firestore.rules`, `storage.rules` y `firestore.indexes.json`).
- [ ] Backend desplegado bajo la cuenta de Martín (`VITE_API_BASE_URL` y `BACKEND_PUBLIC_URL`).

### C. Activación de Mercado Pago (solo cuando Martín esté listo para cobrar)
- [ ] Cuenta Mercado Pago vendedora de Martín con KYC aprobado y CBU/cuenta bancaria de retiro propia.
- [ ] App de Mercado Pago creada en la cuenta de Martín.
- [ ] Primero probar en `MP_MODE=sandbox` con credenciales de prueba de Mercado Pago.
- [ ] Cargar credenciales de producción (`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`), registrar el webhook `https://<backend-de-martin>/api/billing/webhooks/mercadopago` para eventos `payment`, `subscription_preapproval` y `subscription_authorized_payment`, y cambiar `MP_MODE=live`.
- [ ] Verificar que `MP_MODE=live` deshabilita automáticamente el simulador sandbox (`/api/billing/sandbox/simulate`).
