export interface SeoInput {
  title: string
  description: string
  canonicalPath?: string
  type?: 'website' | 'article'
  noIndex?: boolean
  structuredData?: Record<string, unknown> | Record<string, unknown>[]
}

function upsertMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector(selector) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    document.head.appendChild(el)
  }
  Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v))
}

export function applySeo(input: SeoInput) {
  if (typeof document === 'undefined') return () => {}
  document.title = input.title
  upsertMeta('meta[name="description"]', { name: 'description', content: input.description })
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: input.title })
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: input.description })
  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: input.type || 'website' })
  upsertMeta('meta[property="og:locale"]', { property: 'og:locale', content: 'es_AR' })
  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' })

  const configured = (import.meta.env.VITE_PUBLIC_SITE_URL || '').replace(/\/$/, '')
  const isPreviewHost =
    !configured ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname.endsWith('.pages.dev') ||
    window.location.hostname.endsWith('.workers.dev')

  const shouldNoIndex = Boolean(input.noIndex || isPreviewHost)
  upsertMeta('meta[name="robots"]', {
    name: 'robots',
    content: shouldNoIndex ? 'noindex, nofollow' : 'index, follow',
  })

  const base = configured || window.location.origin
  const canonical = base + (input.canonicalPath || '/')
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
  if (!link) {
    link = document.createElement('link')
    link.rel = 'canonical'
    document.head.appendChild(link)
  }
  link.href = canonical
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonical })

  document.getElementById('page-structured-data')?.remove()
  if (input.structuredData && !shouldNoIndex) {
    const script = document.createElement('script')
    script.id = 'page-structured-data'
    script.type = 'application/ld+json'
    script.text = JSON.stringify(input.structuredData)
    document.head.appendChild(script)
  }
  return () => {
    document.getElementById('page-structured-data')?.remove()
  }
}
