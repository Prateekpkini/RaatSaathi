import {defineConfig} from '@playwright/test'

export default defineConfig({
  testDir:'./tests',
  testMatch:'**/*.spec.ts',
  workers:1,
  timeout:60000,
  expect:{timeout:10000},
  use:{
    baseURL:'http://127.0.0.1:5173',
    deviceScaleFactor:process.env.CAPTURE?2:1,
    viewport:{width:1366,height:768},
    trace:'retain-on-failure',
    screenshot:'only-on-failure'
  },
  webServer:{
    command:'npm run dev',url:'http://127.0.0.1:5173',
    reuseExistingServer:true, timeout:60000
  }
})
