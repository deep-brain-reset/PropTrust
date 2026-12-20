# Cloudflare Pages vs Workers — Diagnóstico y Decisión (PR #12)

## Diagnóstico del error en PR #12
- En `main` (`2c9bba4`) existía `public/_redirects` con la regla `/* /index.html 200`.
- En Cloudflare Pages, el fallback de SPA funciona **automáticamente** cuando el directorio `dist/` no contiene un archivo `404.html`.
- Al incluir `/* /index.html 200` en `public/_redirects`, Cloudflare/Wrangler rechaza el despliegue con el **error `100324`** (bucle infinito de redirección SPA).
- Además, en la cuenta Cloudflare de desarrollo de Marcelo (`Willabovefear@gmail.com's Account`) existe un Worker placeholder llamado `proptrust` que **no debe usarse** como aplicación pública ni transferirse como cuenta completa.

## Decisión recomendada
1. **Conservar el despliegue del frontend como Cloudflare Pages** (capa gratuita, US$0/mes, ancho de banda ilimitado, HTTPS automático y previews aislados por rama).
2. **Eliminar `public/_redirects`** en esta rama (integrando la corrección de PR #12) para evitar el error `100324` y aprovechar el SPA fallback nativo de Cloudflare Pages para rutas directas (`/propiedades`, `/propiedad/:id`, `/propiedades/caba/palermo`, `/planes`, `/profesional/:id`, etc.).
3. **Al momento de la entrega a Martín:** crear el proyecto `proptrust` directamente dentro de la **cuenta Cloudflare propia de Martín**, conectando el repositorio transferido/forked de Martín y configurando allí su dominio y DNS (sin publicar todavía ni tocar DNS sin aprobación).

## Configuración recomendada de Cloudflare Pages (cuenta de Martín)
- **Framework preset:** Vite
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Node version:** `22`
- **Production branch:** `main` (mantener deshabilitado hasta completar el checklist de producción y traspaso).
- **Preview deployments:** Habilitados solo para ramas de desarrollo/staging con `robots.txt` y `noindex` activos cuando no sea el dominio de producción.
