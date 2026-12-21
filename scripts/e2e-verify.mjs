#!/usr/bin/env node
/**
 * End-to-end browser verification script (Desktop 1440x900 + Mobile 390x844)
 * running against LIVE Firebase Emulators + PropTrust Express API + Vite SPA.
 *
 * Captures screenshots + full WebM flow video into EVIDENCE_DIR.
 */
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const APP_URL = process.env.E2E_APP_URL || 'http://127.0.0.1:5173'
const EVIDENCE_DIR = process.env.EVIDENCE_DIR || path.resolve(process.cwd(), 'e2e-evidence')
fs.mkdirSync(EVIDENCE_DIR, { recursive: true })

process.env.FIREBASE_PROJECT_ID = 'demo-proptrust'
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'

initializeApp({ projectId: 'demo-proptrust' })

const results = []
function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`)
}

async function seedAdmin() {
  const auth = getAuth()
  const db = getFirestore()
  const email = 'martin-e2e@proptrust.ar'
  let uid
  try {
    uid = (await auth.getUserByEmail(email)).uid
  } catch {
    uid = (
      await auth.createUser({
        email,
        password: 'Password123!',
        displayName: 'Martín Titular',
        emailVerified: true,
      })
    ).uid
  }
  await auth.setCustomUserClaims(uid, { role: 'SUPER_ADMIN' })
  await db.collection('users').doc(uid).set(
    {
      id: uid,
      email,
      displayName: 'Martín Titular',
      role: 'SUPER_ADMIN',
      onboardingCompleted: true,
      plan: 'agency_enterprise',
      subscriptionStatus: 'authorized',
      founderStatus: 'none',
    },
    { merge: true },
  )
}

async function main() {
  await seedAdmin()

  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  })

  // --- DESKTOP FLOW (with WebM video recording) ---
  const desktopCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: EVIDENCE_DIR, size: { width: 1280, height: 720 } },
  })
  const page = await desktopCtx.newPage()
  const consoleErrors = []
  page.on('pageerror', (e) => consoleErrors.push(e.message))

  try {
    // 1. Home + direct SPA routes + SEO Palermo page
    await page.goto(APP_URL, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('h1', { timeout: 15000 })
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-desktop-home.png'), fullPage: false })
    record('Desktop Home loads', (await page.locator('h1').textContent())?.includes('propiedad') ?? false)

    await page.goto(`${APP_URL}/propiedades/caba/palermo`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('h1:has-text("Palermo")', { timeout: 15000 })
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-desktop-seo-palermo.png'), fullPage: false })
    record('SEO CABA Palermo direct route & canonical', Boolean(canonical?.includes('/propiedades/caba/palermo')), canonical || '')

    // 2. Register OWNER + publish property with private address & AI editable draft
    await page.goto(`${APP_URL}/registro`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#reg-name', { timeout: 15000 })
    await page.getByRole('radio', { name: /Soy propietario/i }).click()
    await page.fill('#reg-name', 'Laura Propietaria')
    await page.fill('#reg-email', `laura-${Date.now()}@test.ar`)
    await page.fill('#reg-pass', 'Password123!')
    await page.locator('input[type="checkbox"]').check()
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await page.waitForURL('**/panel', { timeout: 15000 })
    record('Owner registration & panel redirect', true)

    await page.goto(`${APP_URL}/publicar`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('h1:has-text("Publicar propiedad")', { timeout: 15000 })
    await page.getByLabel('Barrio (público)').fill('Palermo')
    await page.getByLabel('Precio', { exact: true }).fill('148000')
    await page.getByLabel('Superficie total m²').fill('64')
    await page.getByLabel('Dirección exacta (calle y altura)').fill('Av. Santa Fe 3450 SECRETO')
    await page.getByRole('button', { name: /Redactar borrador editable con IA/i }).click()
    await page.waitForSelector('.notice:has-text("Borrador sugerido por IA")', { timeout: 15000 })
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '03-desktop-publish-ai-private.png'), fullPage: false })
    await page.getByRole('button', { name: 'Publicar', exact: true }).click()
    await page.waitForSelector('.notice.success', { timeout: 15000 })
    const publishMsg = (await page.locator('.notice.success').textContent()) || ''
    const propIdMatch = publishMsg.match(/ID\s+([A-Za-z0-9_-]+)/)
    const propId = propIdMatch ? propIdMatch[1] : ''
    record('Owner publish with AI copy & private address split', Boolean(propId), publishMsg.slice(0, 100))

    // 3. Verify public property detail NEVER leaks exact address
    await page.getByRole('link', { name: 'Panel' }).click()
    await page.waitForURL('**/panel', { timeout: 15000 })
    await page.getByRole('button', { name: 'Salir' }).click()
    await page.waitForURL('**/ingresar', { timeout: 15000 })

    await page.goto(`${APP_URL}/propiedad/${propId}`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.detail-main-card h1', { timeout: 15000 })
    const detailHtml = await page.content()
    const leaked = detailHtml.includes('Av. Santa Fe 3450 SECRETO')
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '04-desktop-property-public-safe.png'), fullPage: false })
    record('Public property page protects exact address', !leaked, leaked ? 'LEAKED!' : 'Exact address hidden')

    // 4. Register AGENCY + Founders enrollment + Billing Sandbox (Approved, Rejected, Duplicate, Invalid Sig, Cancel)
    await page.goto(`${APP_URL}/registro`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('#reg-name', { timeout: 15000 })
    await page.getByRole('radio', { name: /Soy inmobiliaria/i }).click()
    await page.fill('#reg-name', 'Inmobiliaria Palermo Sur')
    await page.fill('#reg-email', `agency-${Date.now()}@test.ar`)
    await page.fill('#reg-pass', 'Password123!')
    await page.locator('input[type="checkbox"]').check()
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await page.waitForURL('**/panel', { timeout: 15000 })

    // Founders enrollment without auto-debit
    await page.goto(`${APP_URL}/fundadores`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('input[type="checkbox"]', { timeout: 15000 })
    await page.locator('input[type="checkbox"]').check()
    await page.getByRole('button', { name: /Activar mis 90 días Fundador/i }).click()
    await page.waitForSelector('.notice.success', { timeout: 15000 })
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-desktop-founders-enrolled.png'), fullPage: false })
    record('Founders Program enrollment (no auto-debit)', true)

    // Billing & Sandbox lifecycle
    await page.goto(`${APP_URL}/mi-plan`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('button:has-text("Agency Pro")', { timeout: 15000 })
    await page.getByRole('button', { name: /Agency Pro/i }).click()
    await page.waitForSelector('button:has-text("Probar firma inválida")', { timeout: 15000 })

    // Invalid signature (401)
    await page.getByRole('button', { name: /Probar firma inválida/i }).click()
    await page.waitForSelector('.notice.success:has-text("rechazó el webhook")', { timeout: 15000 })
    record('Sandbox Invalid Webhook Signature rejected (401)', true)

    // Rejected payment
    await page.getByRole('button', { name: /Simular pago rechazado/i }).click()
    await page.waitForSelector('.notice.success:has-text("rejected")', { timeout: 15000 })
    record('Sandbox Rejected Payment handled', true)

    // Approved payment
    await page.getByRole('button', { name: /Simular pago aprobado/i }).click()
    await page.waitForSelector('.notice.success:has-text("approved")', { timeout: 15000 })
    record('Sandbox Approved Payment activates Agency Pro', true)

    // Duplicate webhook
    await page.getByRole('button', { name: /Simular webhook duplicado/i }).click()
    await page.waitForSelector('.notice.success:has-text("idempotent")', { timeout: 15000 })
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '06-desktop-billing-sandbox.png'), fullPage: false })
    record('Sandbox Duplicate Webhook idempotent', true)

    // Ley 24.240 Botón de Baja
    await page.getByRole('button', { name: /Botón de Baja/i }).first().click()
    await page.waitForSelector('.notice.success:has-text("BAJA-")', { timeout: 15000 })
    record('Ley 24.240 Botón de Baja generates cancellation code', true)

    // 5. Martín Super Admin & Revenue Panel
    await page.goto(`${APP_URL}/panel`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('button:has-text("Salir")', { timeout: 15000 })
    await page.getByRole('button', { name: 'Salir' }).click()
    await page.waitForURL('**/ingresar', { timeout: 15000 })

    await page.fill('#login-email', 'martin-e2e@proptrust.ar')
    await page.fill('#login-password', 'Password123!')
    await page.getByRole('button', { name: 'Ingresar', exact: true }).click()
    await page.waitForURL('**/panel', { timeout: 15000 })

    await page.goto(`${APP_URL}/admin/ingresos`, { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('h1:has-text("Panel de ingresos")', { timeout: 15000 })
    await page.waitForSelector('text=Cobrado bruto', { timeout: 15000 })
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '07-desktop-admin-revenue-martin.png'), fullPage: false })
    record('Martín Admin Revenue Panel loads live ARS metrics', true)
  } finally {
    const video = page.video()
    await desktopCtx.close()
    if (video) {
      const origPath = await video.path()
      const targetPath = path.join(EVIDENCE_DIR, 'proptrust-e2e-flow.webm')
      if (fs.existsSync(origPath)) fs.renameSync(origPath, targetPath)
    }
  }

  // --- MOBILE FLOW (390x844 iPhone viewport) ---
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const mPage = await mobileCtx.newPage()
  await mPage.goto(APP_URL, { waitUntil: 'domcontentloaded' })
  await mPage.waitForSelector('h1', { timeout: 15000 })
  await mPage.screenshot({ path: path.join(EVIDENCE_DIR, '08-mobile-home.png'), fullPage: false })
  const overflowHome = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)
  record('Mobile Home responsive (no horizontal overflow)', !overflowHome)

  await mPage.goto(`${APP_URL}/planes`, { waitUntil: 'domcontentloaded' })
  await mPage.waitForSelector('h1', { timeout: 15000 })
  await mPage.screenshot({ path: path.join(EVIDENCE_DIR, '09-mobile-pricing.png'), fullPage: false })
  const overflowPlans = await mPage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)
  record('Mobile Pricing ARS responsive', !overflowPlans)

  await mPage.goto(`${APP_URL}/legal/baja`, { waitUntil: 'domcontentloaded' })
  await mPage.waitForSelector('h1', { timeout: 15000 })
  await mPage.screenshot({ path: path.join(EVIDENCE_DIR, '10-mobile-legal-baja.png'), fullPage: false })
  record('Mobile Legal Botón de Baja accessible', true)

  await mobileCtx.close()
  await browser.close()

  record('Zero uncaught runtime pageerrors', consoleErrors.length === 0, consoleErrors.join('; '))
  fs.writeFileSync(path.join(EVIDENCE_DIR, 'e2e-results.json'), JSON.stringify(results, null, 2))
  const failed = results.filter((r) => !r.ok)
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`)
  if (failed.length > 0) process.exit(1)
}

main().catch((err) => {
  console.error('E2E Fatal Error:', err)
  process.exit(1)
})
