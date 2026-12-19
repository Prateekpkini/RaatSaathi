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
const task = name => run(process.execPath, npm, 'run', name)
mkdirSync('.local', { recursive: true })
switch(process.argv[2]) {
  case 'setup':
    if (!existsSync(py)) run(process.env.PYTHON || (win ? 'python' : 'python3'), '-m', 'venv', '.venv')
    python('pip', 'install', '-r', 'requirements-dev.txt')
    run(process.execPath, npm, 'ci', '--no-fund', '--no-audit')
    python('benchmark')
    break
  case 'dev': {
    console.log('RaatSaathi → http://127.0.0.1:5173')
    const api = spawn(py, ['-m','uvicorn','backend.app.api:app','--host','127.0.0.1','--port','8000'], {stdio:'inherit'})
    const ui = spawn(process.execPath,[resolve('node_modules/vite/bin/vite.js')],{stdio:'inherit'})
    function stop(code) {
      for (const proc of [api,ui]) if (proc.exitCode === null) proc.kill()
      process.exitCode = code || 0
    }
    api.on('exit',stop)
    ui.on('exit',stop)
    process.on('SIGINT',()=>stop(0))
    process.on('SIGTERM',()=>stop(0))
    break
  }
  case 'lint': python('ruff','check','backend','benchmark.py','tests','scripts'); break
  case 'benchmark': python('benchmark'); break
  case 'smoke': python('scripts.smoke', ...process.argv.slice(3)); break
  case 'verify':
    task('lint')
    python('pytest','-q','tests')
    python('benchmark')
    task('build')
    break
  default: throw Error('Unknown command')
}
