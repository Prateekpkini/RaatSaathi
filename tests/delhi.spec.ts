import { expect, test, type Page } from '@playwright/test'
import { arrivalWindow } from '../src/fog'
import type { Board } from '../src/model'

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const score = (page: Page, n: number) =>
  expect(page.getByRole('heading', { name: n + ' of 7 matched' })).toBeVisible()
const outbound = new WeakMap<object, string[]>()

test('fog calculations include the exact expiry boundary', () => {
  expect(arrivalWindow(600_000, 0, 300)).toEqual({
    status: 'within-window',
    etaMs: 300_000,
    slackSeconds: 300,
  })
  expect(arrivalWindow(600_000, 0, 300, 8)).toEqual({
    status: 'at-risk',
    etaMs: 780_000,
    slackSeconds: -180,
  })
  expect(arrivalWindow(600_000, 600_000, 0)).toEqual({ status: 'expired' })
  expect(arrivalWindow(600_000, 0, NaN)).toEqual({ status: 'unknown' })
  expect(arrivalWindow(600_000, 0, 600)).toMatchObject({ status: 'at-risk', slackSeconds: 0 })
})

test.beforeEach(async ({ context, baseURL }) => {
  const unexpected: string[] = []
  outbound.set(context, unexpected)
  // Browser calls only the same app and configured tiles. Fail closed on every other transport.
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === new URL(baseURL!).origin) return route.continue()
    if (url.hostname === 'tile.openstreetmap.org' && route.request().method() === 'GET')
      return route.abort()
    unexpected.push(url.origin)
    return route.abort()
  })
  if (!baseURL) throw Error('Test requires local frontend and API')
})
test.afterEach(({ context }) => expect(outbound.get(context)).toEqual([]))

test('three real routes, shared view mode state and all directory records', async ({ page }) => {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  await page.goto('/')
  await score(page, 5)
  await click(page, 'Delhi map')
  await expect(
    page.getByText('Real shelter locations · Simulated requests and availability'),
  ).toBeVisible()
  await expect(page.getByText('Street tiles unavailable')).toBeVisible()
  await expect(page.locator('.route-summary')).toContainText('Jama Masjid III')
  await expect(page.locator('.route-summary')).toContainText('1.91 km')
  await click(page, 'Plan together')
  await score(page, 7)
  await expect(page.locator('.route-summary')).toContainText('Raza Bazar, Bangla Sahib')
  await expect(page.locator('.route-summary')).toContainText('4.72 km')
  await click(page, 'Replay van')
  await expect(page.locator('.van-pin')).toBeVisible()
  await click(page, 'Directions')
  await expect(page.getByRole('listitem').first()).toContainText('Start')
  await expect(page.getByText('Synthetic pickup', { exact: false })).toBeVisible()
  await click(page, 'Close map details')
  for (const id of ['F02', 'F03']) {
    await page.getByLabel('Family route').selectOption(id)
    await expect(page.locator('.route-summary')).toContainText('Jama Masjid III')
    await expect(page.locator('.route-summary')).toContainText('Saved route')
  }
  await click(page, 'Fit all')
  await expect(page.locator('[data-shelters*="236"][data-shelters*="250"]')).toBeVisible()
  await page.locator('[data-shelters*="236"][data-shelters*="250"]').click()
  await expect(page.getByRole('dialog')).toContainText('NS 250')
  await click(page, 'Close map details')
  await page.getByRole('button', { name: 'Shelters 15' }).click()
  await expect(page.locator('.directory-row')).toHaveCount(15)
  await page.getByLabel('Search directory').fill('036')
  await page.locator('.directory-row').click()
  await page.getByText('Official contacts · reference only').click()
  await expect(page.locator('.official')).toContainText('Managing agency')
  await expect(page.locator('.official')).toContainText('14461')
  await expect(page.locator('a[href^="tel:"],a[href^="mailto:"],a[href^="sms:"]')).toHaveCount(0)
  await click(page, 'Close map details')
  await click(page, 'List')
  await score(page, 7)
  await click(page, 'Overview')
  await score(page, 7)
  expect(issues).toEqual([])
})

test('pickup edit, network failure, retry and geographic comparison', async ({ page }) => {
  await page.goto('/')
  await score(page, 5)
  await click(page, 'Delhi map')
  await click(page, 'Recalculate with road times')
  await expect(page.getByText(/Allocation uses road estimates/)).toBeVisible()
  await click(page, 'Use fixture times')
  await expect(page.getByText(/Allocation uses fixture times/)).toBeVisible()
  await click(page, 'Move pickup')
  await page.getByLabel('Latitude', { exact: true }).fill('28.64111')
  await page.getByLabel('Longitude', { exact: true }).fill('77.24111')
  await click(page, 'Confirm pickup')
  await expect(page.getByText('Custom demo pickup', { exact: true })).toBeVisible()
  await expect(page.locator('.route-summary')).toContainText('Route unavailable')
  await click(page, 'Retry')
  await expect(page.locator('.route-summary')).toContainText('No saved route')
  await click(page, 'Demo tools')
  await click(page, 'Reset scenario')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Overview', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await score(page, 5)
  await click(page, 'Delhi map')
  await expect(page.locator('.route-summary')).toContainText('Saved route')
})

test('Beat the fog uses exact saved routing and never mutates hold', async ({ page, request }) => {
  await page.goto('/')
  await score(page, 5)
  await click(page, 'Plan together')
  await score(page, 7)
  await click(page, 'Review & send')
  await expect(page.getByRole('dialog')).toContainText('No message sent')
  await click(page, 'Send proposals')
  const url = '/api/sessions/' + new URL(page.url()).hash.slice(1)
  await expect(page.getByText('Awaiting caretaker approval')).toBeVisible()
  await click(page, 'Caretaker')
  await click(page, 'B · Neem Hall')
  await click(page, 'Accept')
  await expect(page.getByText(/Demo arrival code/)).toBeVisible()
  const before: Board = await (await request.get(url)).json()
  expect(before.families[0].status).toBe('held')
  await click(page, 'Delhi map')
  await expect(page.getByText('Will they arrive in time?')).toBeVisible()
  await expect(page.locator('.fog-panel')).toContainText('to spare')
  await click(page, 'Fog delay +8 min')
  await expect(page.locator('.fog-panel')).toContainText('late')
  const after: Board = await (await request.get(url)).json()
  expect(after.version).toBe(before.version)
  expect(after.families[0].expires).toBe(before.families[0].expires)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.leaflet-control-attribution')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.setViewportSize({ width: 360, height: 780 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

test('a slow former destination never replaces the reassigned route', async ({ page }) => {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const started = page.waitForRequest('**/routes/F01/113')
  await page.route('**/routes/F01/113', async (route) => {
    await gate
    await route.continue().catch(() => {})
  })
  try {
    await page.goto('/')
    await score(page, 5)
    await click(page, 'Delhi map')
    await started
    await click(page, 'Plan together')
    await score(page, 7)
    await expect(page.locator('.route-summary')).toContainText('4.72 km')
  } finally {
    release()
  }
  await expect(page.locator('.route-summary')).toContainText('Raza Bazar')
})
