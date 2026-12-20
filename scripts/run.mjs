import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const win = process.platform === 'win32'
const py = win ? '.venv/Scripts/python.exe' : '.venv/bin/python'
const npm = process.env.npm_execpath
function run(cmd, ...args) {
  const result = spawnSync(cmd, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
const python = (...args) => run(py, '-m', ...args)
const task = (name) => run(process.execPath, npm, 'run', name)
mkdirSync('.local', { recursive: true })
switch (process.argv[2]) {
  case 'setup':
    if (!existsSync(py)) run(process.env.PYTHON || (win ? 'python' : 'python3'), '-m', 'venv', '.venv')
    python('pip', 'install', '-r', 'requirements-dev.txt')
    run(process.execPath, npm, 'ci', '--no-fund', '--no-audit')
    python('benchmark')
    break
  case 'proof': {
    const sam = win ? '.local/sam/Scripts/sam.exe' : '.local/sam/bin/sam'
    python('scripts.smoke', '--sam', existsSync(sam) ? sam : 'sam')
    break
  }
  case 'dynamo':
  case 'dev': {
    const apiPort = process.env.RAATSAATHI_API_PORT || '8000'
    const uiPort = process.env.RAATSAATHI_UI_PORT || '5173'
    const uiOrigin = 'http://127.0.0.1:' + uiPort
    const apiOrigin = 'http://127.0.0.1:' + apiPort
    process.env.ALLOWED_ORIGIN ||= uiOrigin
    process.env.RAATSAATHI_DEMO_ROUTING ??= '1'
    if (process.argv[2] === 'dynamo') {
      python('scripts.smoke', '--init')
      process.env.TABLE_NAME = 'RaatSaathiLocal'
      process.env.DYNAMO_ENDPOINT = 'http://127.0.0.1:8100'
    } else {
      delete process.env.TABLE_NAME
      delete process.env.DYNAMO_ENDPOINT
    }

    const api = spawn(
      py,
      ['-m', 'uvicorn', 'backend.app.api:app', '--host', '127.0.0.1', '--port', apiPort],
      { stdio: 'inherit' },
    )
    let ui
    let stopped = false
    function stop(code) {
      if (stopped) return
      stopped = true
      for (const proc of [api, ui]) if (proc && proc.exitCode === null) proc.kill()
      process.exitCode = code || 0
    }
    api.on('exit', stop)
    api.on('error', () => {
      console.error('Run npm run setup first')
      stop(1)
    })
    process.on('SIGINT', () => stop(0))
    process.on('SIGTERM', () => stop(0))
    const deadline = Date.now() + 30000
    while (!stopped) {
      try {
        const response = await fetch(apiOrigin + '/api/sessions', {
          method: 'OPTIONS',
          headers: {
            Origin: process.env.ALLOWED_ORIGIN,
            'Access-Control-Request-Method': 'POST',
          },
          signal: AbortSignal.timeout(1000),
        })
        if (response.ok && response.headers.has('x-request-id')) break
      } catch {
        /* FastAPI is starting. */
      }
      if (Date.now() > deadline) {
        console.error('API startup timed out')
        stop(1)
        break
      }
      await new Promise((done) => setTimeout(done, 200))
    }
    if (!stopped) {
      console.log('RaatSaathi → ' + uiOrigin)
      ui = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js')], { stdio: 'inherit' })
      ui.on('exit', stop)
    }
    break
  }
  case 'lint':
    python('ruff', 'check', 'backend', 'benchmark.py', 'tests', 'scripts')
    break
  case 'benchmark':
    python('benchmark')
    break
  case 'smoke':
    python('scripts.smoke', ...process.argv.slice(3))
    break
  case 'verify':
    task('lint')
    python('pytest', '-q', 'tests')
    python('benchmark')
    task('build')
    break
  default:
    throw Error('Unknown command')
}
