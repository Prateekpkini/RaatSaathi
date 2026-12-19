import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('accessible opening, reduced motion comparison, mobile request sheet', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const plan = page.getByRole('button', { name: 'Plan together' })
  await expect(plan).toBeVisible()
  const scan = async () => {
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    const issues = result.violations.flatMap((v) =>
      v.nodes.map((n) => [v.id, n.target, n.failureSummary]),
    )
    expect(issues).toEqual([])
  }
  await scan()
  await plan.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: '7 of 7 matched' })).toBeVisible()
  await expect(page.locator('.path').first()).toHaveCSS('animation-name', 'none')
  await page.setViewportSize({ width: 360, height: 800 })
  await scan()
  await page.getByRole('button', { name: 'Add request' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await scan()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Add request' })).toBeFocused()
})
