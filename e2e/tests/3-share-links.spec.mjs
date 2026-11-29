import { test, expect } from '@playwright/test'
import { TEXT, failOnPageErrors } from '../helpers.mjs'

// Journey 3 (LR3.2): a public share link opens for someone with no account and no first visit.
// The test database has no shared item yet (parity item P5), so for now this proves the public routes:
// no welcome screen, no sign-in wall, and a wrong link shows one calm message instead of a broken screen.
test('a wrong roshetta link shows the message, with no welcome screen and no sign-in', async ({ page }) => {
  const noErrors = failOnPageErrors(page)
  await page.goto('/r/zzzzzzzz')
  await expect(page.getByText(TEXT.notAvailableLink)).toBeVisible()
  await expect(page.getByRole('button', { name: TEXT.start })).toHaveCount(0)
  noErrors()
})

test('a wrong group link opens a public page with no welcome screen', async ({ page }) => {
  const noErrors = failOnPageErrors(page)
  await page.goto('/g/zzzzzzzz')
  await expect(page.getByRole('button', { name: TEXT.start })).toHaveCount(0)
  await expect(page.locator('body')).not.toBeEmpty()
  await expect(page.getByText(/not available|isn.t available|couldn.t open/i).first()).toBeVisible()
  noErrors()
})

test.skip('a real shared roshetta link opens and shows its drugs', async () => {
  // Waits for one fake shared roshetta on the test database (owner decision, spare only). Then:
  // open /r/<code>, expect the name, the grey safety label and the drugs, with no sign-in.
})
