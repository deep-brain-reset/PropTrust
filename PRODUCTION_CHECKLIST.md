# PropTrust — Production & Handover Checklist

## Estado técnico verificado (rama `feat/proptrust-production-readiness`)
- [x] Auth con recuperación de contraseña, verificación de email, consentimiento legal (Ley 25.326) y bloqueo de rol post-onboarding
- [x] Separación estricta de ficha pública (`properties`) y datos privados (`propertyPrivate`)
- [x] Storage endurecido: fotos de borrador privadas (`properties/drafts`), fotos públicas (`properties/public`), documentos de matrícula privados (`verifications`), bloqueo de SVG XSS
- [x] `firestore.rules` auditado y endurecido: inmutabilidad de `ownerId`, bloqueo de campos privilegiados (`propertyScore`, `trustScore`, `verificationStatus`, `plan`, saldos), aislamiento de agencias, IDs determinísticos contra duplicados y topes de consulta
- [x] Backend seguro de monetización con Mercado Pago (`/preapproval` + Checkout Pro), precios validados en servidor, webhooks HMAC-SHA256 idempotentes, conciliación, bajas (Ley 24.240), reembolsos, libro de facturas ARCA y panel de ingresos
- [x] Programa Fundadores atómico (50 cupos, 90 días, `autoRenewEnabled: false` sin débito automático)
- [x] Flujos completos: comprador (favoritos, consultas, cancelación de visitas), dueño (galería, modal accesible de edición), profesional (matrícula privada, retirar propuestas), admin (verificación con dossier, transacciones verificadas, auditoría, ingresos)
- [x] IA Gemini controlada (redacción editable, detector de inconsistencias, respuesta CRM) con cuota mensual por plan, tope global diario y bloqueo de decisiones sobre elegibilidad de personas
- [x] SEO técnico: `sitemap.xml` real generado en build, canonical, JSON-LD, 12 landings públicas por barrio de CABA, `robots.txt` + `noindex` en rutas privadas/preview
- [x] Corrección PR #12 integrada: `public/_redirects` eliminado para evitar error 100324 en Cloudflare Pages

## Requiere aprobación y acción personal de Martín antes de producción real
- [ ] Crear cuentas propias de Martín (GitHub, Cloudflare, Firebase/GCP, dominio, correo, Mercado Pago) siguiendo `docs/TRASPASO_TITULARIDAD_MARTIN.md`
- [ ] Definir precios finales en ARS y encuadre fiscal ARCA/AGIP con contador (`docs/MODELO_COMERCIAL_FINANCIERO.md`)
- [ ] Revisar textos legales (`/legal/terminos`, `/legal/privacidad`, `/legal/baja`) con asesor legal e inscribir base de datos en AAIP (`docs/CUMPLIMIENTO_LEGAL_AR.md`)
- [ ] Cargar credenciales de Firebase y Mercado Pago **de Martín** (primero `sandbox`, luego `live`)
- [ ] Ejecutar `node scripts/bootstrap-super-admin.mjs --email <email-de-martin>` para habilitar el primer `SUPER_ADMIN`
- [ ] Aprobar habilitación de hosting productivo, DNS y (si corresponde) plan Firebase Blaze / backend gestionado
