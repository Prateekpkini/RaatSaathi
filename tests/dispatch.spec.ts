import { expect, test, type Page } from '@playwright/test'
import type { Board } from '../src/model'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = async (p: Page, name: string) => button(p, name).click()
const score = (p: Page, n: number) =>
  expect(p.getByRole('heading', { name: n + ' of 7 matched' })).toBeVisible()
const tool = async (p: Page, name: string) => {
  await click(p, 'Demo tools')
  await click(p, name)
}
const close = async (p: Page) => click(p, 'Close')
const reset = async (p: Page) => {
  await tool(p, 'Reset scenario')
  await expect(p.getByRole('dialog')).toHaveCount(0)
  await score(p, 5)
}
const capture = async (p: Page, name: string) => {
  if (process.env.CAPTURE)
    await p.screenshot({ path: 'docs/' + name + '.png', animations: 'disabled', scale: 'css' })
}
const errors: string[] = []
function track(p: Page) {
  p.on('pageerror', (err) => errors.push(err.message))
  p.on('console', (msg) => {
    if (msg.type() === 'error' && !/409|422|ERR_FAILED|503/.test(msg.text())) errors.push(msg.text())
  })
  p.on('response', (r) => {
    if (r.status() >= 400 && ![409, 422, 503].includes(r.status()))
      errors.push(r.url() + ' ' + r.status())
  })
}
test.beforeEach(async ({ page }) => {
  errors.length = 0
  track(page)
  await page.goto('/')
  await score(page, 5)
  const runtime = process.env.DYNAMO_TEST === '1' ? 'DynamoDB Local' : 'Local SQLite'
  await expect(page.locator('.runtime')).toHaveText(runtime)
  await page.evaluate(() => document.fonts.ready)
})
test.afterEach(() => expect(errors).toEqual([]))

test('recording rehearsal and isolated double claim', async ({ page: p }) => {
  await click(p, 'Plan together')
  await score(p, 7)
  await expect(
    p.getByText('Moving the family of three to B leaves four places together at A.'),
  ).toBeVisible()
  await click(p, 'Compare nearest first')
  await score(p, 5)
  await click(p, 'Plan together')
  await click(p, 'Review & send')
  await click(p, 'Send proposals')
  await expect(p.getByText('Awaiting caretaker approval')).toBeVisible()
  await tool(p, 'Record one walk-in at A')
  await score(p, 5)
  await expect(p.getByText(/at most/)).toBeVisible()
  await click(p, 'Review shortfall')
  await expect(p.getByText(/human review/)).toBeVisible()
  await close(p)
  await tool(p, 'Test simultaneous claims')
  await expect(p.getByText(/HTTP 200/)).toBeVisible()
  await expect(p.getByText(/HTTP 409/)).toBeVisible()
  await expect(p.getByText(/revision 1 → 2/)).toBeVisible()
  await click(p, 'Test again')
  await expect(p.getByText(/HTTP 409/)).toBeVisible()
  await close(p)
  await score(p, 5)
  await reset(p)
  await click(p, 'Synthetic benchmark')
  await expect(p.getByText(/328 more/)).toBeVisible()
  await close(p)
  for (const name of [
    'Activity',
    'System details',
    'How matching works',
    await p.locator('.runtime').innerText(),
  ]) {
    await click(p, name)
    if (name === 'System details') await click(p, 'Refresh state')
    await p.keyboard.press('Escape')
    await expect(button(p, name)).toBeFocused()
  }
})

test('two tabs, arrival, failed code, hold expiry and caretaker desk', async ({ page: p }) => {
  const other = p.waitForEvent('popup')
  await p.getByText('Caretaker in new tab').click()
  const q = await other
  track(q)
  await expect(q.getByText('Caretaker desk')).toBeVisible()
  await click(p, 'Plan together')
  await click(p, 'Review & send')
  await click(p, 'Send proposals')
  await click(q, 'B · Neem Hall')
  await click(q, 'Accept')
  const code = (await q.getByText(/Demo arrival code/).innerText()).slice(-6)
  await expect(p.getByText('Code ' + code)).toBeVisible()
  await click(q, 'Confirm arrival')
  const input = q.getByLabel('Six-digit arrival code')
  await input.fill(code === '111111' ? '222222' : '111111')
  await click(q, 'Check in family')
  await expect(q.getByText(/Incorrect arrival/)).toBeVisible()
  await input.fill(code)
  await click(q, 'Check in family')
  await expect(q.getByText('0 open · 0 held · 3 occupied')).toBeVisible()
  await expect(p.locator('.family').first().getByText('Arrived', { exact: true })).toBeVisible()
  await click(q, 'A · Lantern House')
  await button(q, 'Accept').first().click()
  await expect(q.getByText(/Demo arrival code/)).toBeVisible()
  await tool(q, 'Advance demo clock · 10 min 1 sec')
  await expect(q.getByText('No proposals sent to A yet.')).toBeVisible()
  await click(q, 'Walk-in +1')
  await expect(q.getByText('3 open · 0 held · 1 occupied')).toBeVisible()
  await q.close()
})

test('walk-in after approval requires manual resolution and keeps the same code', async ({
  page: p,
}) => {
  await click(p, 'Plan together')
  await click(p, 'Review & send')
  await click(p, 'Send proposals')
  await expect(p.getByText('Awaiting caretaker approval')).toBeVisible()
  await p.locator('.shelter').last().click()
  await click(p, 'Open caretaker desk')
  await click(p, 'Accept')
  const code = await p.getByText(/Demo arrival code/).innerText()
  await click(p, 'Walk-in +1')
  await expect(p.getByRole('alert')).toContainText('Over capacity')
  await expect(p.getByText(code)).toBeVisible()
  await click(p, 'Resolve walk-in conflict')
  await click(p, 'Confirm walk-in departure')
  await expect(p.getByRole('alert')).toHaveCount(0)
  await expect(p.getByText(code)).toBeVisible()
  await expect(p.getByText('0 open · 3 held · 0 occupied')).toBeVisible()
})

test('eligibility, inputs, keyboard, stale capacity, decline and cancellation', async ({ page: p }) => {
  await click(p, 'List view')
  await expect(p.getByText(/Waiting · No room/)).toBeVisible()
  await click(p, 'Map view')
  await p.locator('.party').first().focus()
  await expect(p.locator('.family.highlight')).toHaveCount(1)
  await p.keyboard.press('Enter')
  await click(p, 'Edit request')
  await p.getByLabel('Family consents').uncheck()
  await click(p, 'Save request')
  await expect(p.getByText('No consent')).toBeVisible()
  await click(p, 'Add request')
  const number = p.getByLabel('People in group')
  await number.fill('10')
  await click(p, 'Save request')
  await expect(number).toBeFocused()
  await number.fill('3')
  await p.getByLabel('Pickup zone').selectOption('East Arcade')
  await p.getByLabel('Step-free access').check()
  await p.getByLabel('Family consents').check()
  await click(p, 'Save request')
  await expect(p.getByText('East Arcade')).toBeVisible()
  await tool(p, 'Load step-free fixture')
  await click(p, 'Plan together')
  await score(p, 4)
  await reset(p)
  await tool(p, 'Simulate stale report at A')
  await click(p, 'Open caretaker to refresh report')
  await click(p, 'Refresh report')
  await score(p, 5)
  await click(p, 'Coordinator')
  await click(p, 'Review current plan')
  await click(p, 'Send proposals')
  await click(p, 'Caretaker')
  await click(p, 'Decline')
  await click(p, 'Confirm decline')
  await expect(p.getByText('No proposals sent to A yet.')).toBeVisible()
  await reset(p)
  await click(p, 'Review current plan')
  await click(p, 'Send proposals')
  await click(p, 'Caretaker')
  await click(p, 'Accept')
  await expect(p.getByText(/Demo arrival code/)).toBeVisible()
  await click(p, 'Coordinator')
  await p.locator('.family').first().click()
  await click(p, 'Cancel hold')
  await click(p, 'Confirm cancellation')
  await expect(button(p, 'Plan together')).toBeVisible()
})

test('transport failures preserve last confirmed state, refresh and retry', async ({ page: p }) => {
  await p.route(
    '**/plan',
    (r) => r.fulfill({ status: 503, json: { detail: 'Planner temporarily unavailable' } }),
    { times: 1 },
  )
  await click(p, 'Plan together')
  await expect(p.getByRole('alert')).toContainText('temporarily unavailable')
  await score(p, 5)
  await click(p, 'Refresh')
  await expect(p.getByRole('alert')).toHaveCount(0)
  await click(p, 'Plan together')
  await score(p, 7)
  await click(p, 'Review & send')
  await p.route('**/actions', (r) => r.abort(), { times: 1 })
  await click(p, 'Send proposals')
  await expect(p.getByRole('alert')).toContainText('Connection lost')
  await click(p, 'Refresh')
  await click(p, 'Send proposals')
  await expect(p.getByText('Awaiting caretaker approval')).toBeVisible()
  await p.reload()
  await expect(p.getByText('Awaiting caretaker approval')).toBeVisible()
})

test('stale review prevents submitting changed assignments', async ({ page: p, request }) => {
  await click(p, 'Review current plan')
  const url = '/api/sessions/' + new URL(p.url()).hash.slice(1)
  const board: Board = await (await request.get(url)).json()
  const res = await request.post(url + '/actions', {
    data: { version: board.version, key: crypto.randomUUID(), kind: 'walk', site: 'A' },
  })
  expect(res.status()).toBe(200)
  await expect(p.getByText(/The scenario changed/)).toBeVisible()
  await expect(button(p, 'Send proposals')).toHaveCount(0)
  await click(p, 'Back to board')
  await expect(p.getByText(/at most/)).toBeVisible()
})

for (const [width, height] of [
  [1440, 900],
  [1366, 768],
  [390, 844],
  [360, 800],
]) {
  test('board at ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(240)
    await expect(button(p, 'Plan together')).toBeInViewport({ ratio: 1 })
    await expect(p.locator('.party').last()).toBeInViewport({ ratio: 1 })
    await expect(p.locator('.shelter').last()).toBeInViewport({ ratio: 1 })
    const geometry = await p.evaluate(() => {
      const left = document.querySelector('.party')!.getBoundingClientRect()
      const right = document.querySelector('.shelter')!.getBoundingClientRect()
      return {
        gap: right.left - left.right,
        overflow: document.documentElement.scrollWidth - innerWidth,
      }
    })
    expect(geometry.overflow).toBe(0)
    expect(geometry.gap).toBeGreaterThan(90)
    await capture(p, 'opening-' + width)
    await click(p, 'Plan together')
    await score(p, 7)
    await expect(button(p, 'Review & send')).toBeEnabled()
    await p.mouse.move(0, 0)
    await capture(p, 'joint-' + width)
    await p.locator('.shelter').first().click()
    await expect(p.getByText('Available now')).toBeVisible()
    await expect(p.getByText('4 of 4', { exact: true })).toHaveCount(1)
    await close(p)
    await click(p, 'Review & send')
    await expect(button(p, 'Send proposals')).toBeInViewport()
  })
}
