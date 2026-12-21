#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const siteUrl = (process.env.VITE_PUBLIC_SITE_URL || 'https://proptrust.com.ar').replace(/\/$/, '')
const today = new Date().toISOString().slice(0, 10)

const cabaNeighborhoodSlugs = [
  'palermo',
  'recoleta',
  'belgrano',
  'caballito',
  'villa-crespo',
  'nunez',
  'almagro',
  'colegiales',
  'flores',
  'puerto-madero',
  'san-telmo',
  'villa-urquiza',
]

const routes = [
  { path: '/', priority: '1.0', changefreq: 'daily' },
  { path: '/propiedades', priority: '0.9', changefreq: 'daily' },
  { path: '/profesionales', priority: '0.8', changefreq: 'weekly' },
  { path: '/fundadores', priority: '0.8', changefreq: 'weekly' },
  { path: '/planes', priority: '0.8', changefreq: 'weekly' },
  { path: '/legal/terminos', priority: '0.3', changefreq: 'monthly' },
  { path: '/legal/privacidad', priority: '0.3', changefreq: 'monthly' },
  { path: '/legal/baja', priority: '0.3', changefreq: 'monthly' },
  ...cabaNeighborhoodSlugs.map((slug) => ({
    path: `/propiedades/caba/${slug}`,
    priority: '0.85',
    changefreq: 'daily',
  })),
]

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...routes.map(
    (r) =>
      `  <url>\n    <loc>${siteUrl}${r.path}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`,
  ),
  '</urlset>',
  '',
].join('\n')

const outPath = path.resolve(process.cwd(), 'public/sitemap.xml')
fs.writeFileSync(outPath, xml, 'utf8')
console.log(`Generated ${outPath} with ${routes.length} public URLs (base: ${siteUrl}).`)
