import { createServerApp } from './app.js'

const port = Number(process.env.PORT || '8787')
const app = createServerApp()

app.listen(port, '0.0.0.0', () => {
  console.log(`[PropTrust API] Listening on http://0.0.0.0:${port} (MP_MODE=${process.env.MP_MODE || 'mock'})`)
})
