import { defineConfig } from '@playwright/test'

const dynamo = process.env.DYNAMO_TEST === '1'
const uiPort = dynamo ? '5175' : '5174'
const apiPort = dynamo ? '8002' : '8001'
const url = 'http://127.0.0.1:' + uiPort

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL: url,
    deviceScaleFactor: process.env.CAPTURE ? 2 : 1,
    viewport: { width: 1366, height: 768 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: dynamo ? 'npm run dev:dynamo' : 'npm run dev',
    env: {
      RAATSAATHI_UI_PORT: uiPort,
      RAATSAATHI_API_PORT: apiPort,
      ALLOWED_ORIGIN: url,
      VITE_API_URL: '',
      ROUTE_SERVICE: '',
      RAATSAATHI_DEMO_ROUTING: '0',
    },
    url,
    reuseExistingServer: false,
    timeout: 60000,
  },
})
