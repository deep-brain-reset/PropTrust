# Modelo Comercial y Proyección Financiera Conservadora — PropTrust (Argentina / CABA)

> **Aviso de transparencia:** Las proyecciones siguientes son **escenarios ilustrativos conservadores** para planificación operativa de Martín. No constituyen una promesa ni garantía de rentabilidad, conversión ni volumen de ventas. Todos los montos están expresados en **pesos argentinos (ARS)** a valores de referencia de diciembre 2026 y deben ajustarse periódicamente según inflación y costos reales.

---

## 1. Arquitectura Comercial (100% Ingresos para Martín)

- **Monetización exclusiva de software (SaaS + servicios de plataforma):** PropTrust cobra suscripciones mensuales en ARS a inmobiliarias y corredores, y packs puntuales opcionales vía Checkout Pro.
- **Dueños particulares gratis (ARS $0/mes):** Elimina fricción para construir oferta directa y alimentar el marketplace inverso.
- **Sin intermediación de fondos inmobiliarios en el MVP:** PropTrust **no** cobra señas, reservas, alquileres, compraventas ni honorarios de corretaje de terceros.
- **Programa Fundadores (50 cupos · 90 días):**
  - 0% comisión de plataforma durante 90 días para las primeras 50 inmobiliarias/corredores elegibles.
  - **Sin tarjeta y sin cobro automático (`autoRenewEnabled: false`):** Al finalizar los 90 días, la cuenta pasa automáticamente a estado `founder_expired` y requiere consentimiento expreso del usuario para contratar un plan en Mercado Pago.

---

## 2. Tabla de Precios Propuestos en ARS (Mensual)

| Plan | Público objetivo | Precio mensual (ARS) | Capacidad incluida | Cuota IA / mes |
|---|---|---:|---|---:|
| **Dueño** | Propietarios particulares | **ARS $0** | Hasta 2 avisos activos, consultas, visitas, propuestas | 5 |
| **Agency Basic** | Corredores independientes / inmobiliarias chicas | **ARS $39.900** | Hasta 25 avisos, 1 usuario, CRM, 15 propuestas/mes, Trust Score | 30 |
| **Agency Pro** | Equipos comerciales | **ARS $89.900** | Hasta 120 avisos, 5 usuarios, CRM equipo, propuestas ilimitadas | 150 |
| **Agency Enterprise** | Redes y grandes inmobiliarias | **ARS $199.000** | Hasta 1.000 avisos, 25 usuarios, integraciones, soporte dedicado | 500 |

### Servicios puntuales opcionales (Mercado Pago Checkout Pro — pago único)
- **Visibilidad Destacada (30 días):** ARS $19.900 (etiquetado transparente *"Destacado"*, nunca altera Property Score ni Trust Score).
- **Pack +100 usos Asistente IA:** ARS $14.900.

---

## 3. Estructura de Costos, Comisiones e Impuestos en Argentina (CABA)

1. **Comisión Mercado Pago (Suscripciones / Checkout Pro Argentina):**
   - Acreditación **al instante:** aprox. **6,29% + IVA (21%) = 7,61%** sobre el monto cobrado.
   - Acreditación diferida (14 a 35 días): puede bajar sustancialmente (ej. ~3,49% a 1,49% + IVA según condiciones vigentes de Mercado Pago Argentina). Verificar tabla oficial vigente en la cuenta de Martín antes de activar producción.
   - En el modelo conservador abajo se asume el escenario más caro (**7,61% efectivo**) para no subestimar costos.
2. **Impuestos (estimación referencial — confirmar con contador de Martín):**
   - **Etapa inicial (Monotributo Unificado CABA — ARCA + AGIP):** Cuota fija mensual según categoría de facturación anual (emite Factura C sin discriminar IVA). Permite operar con carga administrativa muy baja al inicio.
   - **Etapa de escala (Responsable Inscripto):** IVA (21%), Ingresos Brutos CABA (AGIP, alícuota servicios/software según encuadre — verificar exenciones de economía del conocimiento o alícuota general ~3%), Ganancias e Impuesto a los Débitos/Créditos bancarios.
   - En los escenarios conservadores se reserva **12% a 18%** para carga fiscal/contable (Monotributo + IIBB + honorarios de contador) como colchón prudente.
3. **Costos fijos mensuales de infraestructura:**
   - **Fase Validación / Lanzamiento (0 a ~500 usuarios activos):** **US$0/mes** (Cloudflare Pages Free + Firebase Spark / emuladores + fallback IA local). Nota: para desplegar Cloud Functions o backend gestionado con salidas externas a Mercado Pago, se requiere backend en capa gratuita (ej. Cloudflare Workers / Railway / Cloud Run free tier) o activar Firebase Blaze con presupuesto tope (estimado **US$5–15/mes** al inicio).
   - **Fase Crecimiento (50 a 200 inmobiliarias pagas):** **US$25–65/mes** (Firebase Blaze + backend + dominio + correo + API Gemini con tope diario configurado).

---

## 4. Escenarios Conservadores de MRR y Margen Neto Estimado para Martín

*(Tipo de cambio referencial orientativo solo para traducir costos de infraestructura USD a ARS: ~ARS $1.200/USD — ajustar al momento de operar).*

| Métrica mensual | Escenario 1: Conservador (Mes 4–6) | Escenario 2: Base (Mes 7–12) | Escenario 3: Crecimiento (Año 2) |
|---|---:|---:|---:|
| Clientes Agency Basic ($39.900) | 12 | 35 | 80 |
| Clientes Agency Pro ($89.900) | 3 | 12 | 35 |
| Clientes Agency Enterprise ($199.000) | 0 | 2 | 6 |
| **Total cuentas pagas** | **15** | **49** | **121** |
| **MRR Bruto (ARS)** | **ARS $748.500** | **ARS $2.873.300** | **ARS $7.532.500** |
| (-) Comisión Mercado Pago est. (7,61% instant.) | -ARS $56.961 | -ARS $218.658 | -ARS $573.223 |
| (-) Provisión reembolsos / contracargos (2%) | -ARS $14.970 | -ARS $57.466 | -ARS $150.650 |
| (-) Infraestructura + dominio + IA (ARS est.) | -ARS $30.000 | -ARS $60.000 | -ARS $120.000 |
| (-) Provisión impuestos y contador (est. 15%) | -ARS $112.275 | -ARS $430.995 | -ARS $1.129.875 |
| **Margen neto estimado para Martín (ARS/mes)** | **~ARS $534.294** | **~ARS $2.106.181** | **~ARS $5.558.752** |
| **Margen neto % aproximado** | ~71% | ~73% | ~74% |

### Notas críticas para Martín
- Durante los **primeros 90 días del Programa Fundadores**, el objetivo principal es **liquidez de oferta y primeras 50 inmobiliarias activas**, por lo que el MRR inicial puede ser cercano a **ARS $0** mientras se valida retención.
- Si Martín configura en Mercado Pago acreditación a **14 o 35 días**, la comisión de cobro baja y el margen neto mejora directamente sin subir precios.
- El panel `/admin/ingresos` calcula automáticamente MRR activo, cobros brutos, comisión estimada de Mercado Pago, neto estimado y exporta CSV listo para facturación electrónica en ARCA.
