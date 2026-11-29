import { test, expect } from '@playwright/test'
import { GENERIC, TEXT, completeFirstVisit, failOnPageErrors, searchAndOpenFirst } from '../helpers.mjs'

// Journey 2 (LR3.2): search by generic name, open the drug, then open the generic page. No sign-in, read-only.
// How the app works (checked 2026-11-29): no search result and no drug page links to the generic page. The only
// taps that open it are links inside written text (for example in a condition or a clinical text block). So this
// journey proves the search and drug page by tapping, and proves the generic page by opening its address, which is
// the same address a text link opens. Tapping a real text link needs test content with such a link (see the plan).
test('search a generic name, open the drug, then the generic page opens', async ({ page }) => {
  const noErrors = failOnPageErrors(page)
  await completeFirstVisit(page)

  await page.goto('/drugs')
  await page.getByText('Generic', { exact: true }).first().click()
  await searchAndOpenFirst(page, GENERIC)
  await expect(page).toHaveURL(/\/drugs\/(?!generic\/|browse|category|group)[^/?#]+/)
  await expect(page.getByText(TEXT.notAvailablePage)).toHaveCount(0)

  console.log('GENERIC PAGE: opened by address (no tap path exists from search or the drug page)')
  await page.goto(`/drugs/generic/${GENERIC.toLowerCase().replace(/\s+/g, '-')}`)
  await expect(page).toHaveURL(/\/drugs\/generic\/[^/?#]+/)
  await expect(page.getByText(TEXT.notAvailablePage)).toHaveCount(0)
  await expect(page.getByText(new RegExp(GENERIC, 'i')).first()).toBeVisible()
  await expect(page.getByText(/related drugs/i).first()).toBeVisible()
  noErrors()
})
