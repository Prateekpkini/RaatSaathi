import { spawnSync } from 'node:child_process'
import { isIP } from 'node:net'
import { mkdirSync, writeFileSync } from 'node:fs'

const value = process.env.VITE_API_URL
let url
try {
  url = new URL(value)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    isIP(url.hostname) ||
    !url.hostname.includes('.') ||
    /\.(?:local|localhost|test|internal|invalid)$/.test(url.hostname)
  )
    throw new Error('Invalid public API origin')
} catch {
  console.error('Set VITE_API_URL to the public HTTPS API origin before building for Amplify.')
  process.exit(1)
}

const run = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], { stdio: 'inherit' })
if (run.error) throw run.error
if (run.status !== 0) process.exit(run.status ?? 1)

const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: https://tile.openstreetmap.org",
  "connect-src 'self' " + url.origin,
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
].join('; ')
const headers = {
  'Content-Security-Policy': csp,
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
}
mkdirSync('.local', { recursive: true })
const yaml = ['customHeaders:', "  - pattern: '**'", '    headers:']
for (const [key, value] of Object.entries(headers))
  yaml.push('      - key: ' + key, '        value: ' + JSON.stringify(value))
writeFileSync('.local/amplify-headers.yml', yaml.join('\n') + '\n')
const revision = process.env.AWS_COMMIT_ID || process.env.RAATSAATHI_REVISION || ''
writeFileSync('dist/release.json', JSON.stringify({ revision }, null, 2) + '\n')
console.log('Amplify bundle ready in dist. Apply .local/amplify-headers.yml to the hosting app.')
