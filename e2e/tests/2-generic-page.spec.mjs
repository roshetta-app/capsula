import { test, expect } from '@playwright/test'
import { GENERIC, TEXT, completeFirstVisit, failOnPageErrors, searchAndOpenFirst } from '../helpers.mjs'

// Journey 2 (LR3.2): search a drug by its generic name and open the generic page. No sign-in, read-only.
test('search a generic name and open its generic page', async ({ page }, testInfo) => {
  const noErrors = failOnPageErrors(page)
  await completeFirstVisit(page)

  await page.goto('/drugs')
  await page.getByText('Generic', { exact: true }).first().click()
  await searchAndOpenFirst(page, GENERIC)
  await expect(page).toHaveURL(/\/drugs\/[^/?#]+/)

  // From the drug page, follow its link to the generic page when the page has one; if the link cannot be
  // found, open the generic address directly and SAY SO in the report so it is not mistaken for a full pass.
  const link = page.locator('a[href*="/drugs/generic/"]').first()
  if (await link.count()) {
    console.log('GENERIC PAGE: opened by the link on the drug page')
    await link.click()
  } else {
    console.log('GENERIC PAGE: link not found on the drug page, opened by address instead (partial pass)')
    testInfo.annotations.push({ type: 'note', description: 'Generic page opened by address, not by a link from the drug page.' })
    await page.goto(`/drugs/generic/${GENERIC.toLowerCase().replace(/\s+/g, '-')}`)
  }

  await expect(page).toHaveURL(/\/drugs\/generic\/[^/?#]+/)
  await expect(page.getByText(TEXT.notAvailablePage)).toHaveCount(0)
  await expect(page.getByText(new RegExp(GENERIC, 'i')).first()).toBeVisible()
  await expect(page.getByText(/related drugs/i).first()).toBeVisible()
  noErrors()
})
