import { test, expect } from '@playwright/test'
import { SHARED_ROSHETTA, TEXT, failOnPageErrors } from '../helpers.mjs'

// Journey 3 (LR3.2): a public share link opens for someone with no account and no first visit.
// Proves the public routes: no welcome screen, no sign-in wall, a wrong link shows one calm message instead of a
// broken screen, and a real shared roshetta shows its name, drugs, note and safety label.
// Opening the real link counts as a visit on the TEST database (view count and usage log).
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

test('a real shared roshetta link opens and shows its drugs', async ({ page }) => {
  const noErrors = failOnPageErrors(page)
  const shown = (what) => page.getByText(what).filter({ visible: true }).first()
  await page.goto(`/r/${SHARED_ROSHETTA.code}`)
  await expect(shown(SHARED_ROSHETTA.name)).toBeVisible()
  for (const drug of SHARED_ROSHETTA.drugs) await expect(shown(drug)).toBeVisible()
  await expect(shown(SHARED_ROSHETTA.note)).toBeVisible()
  await expect(shown(SHARED_ROSHETTA.safetyLabel)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save a copy' })).toBeVisible()
  await expect(page.getByText(TEXT.notAvailableLink)).toHaveCount(0)
  await expect(page.getByRole('button', { name: TEXT.start })).toHaveCount(0)
  noErrors()
})
