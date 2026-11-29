import { test, expect } from '@playwright/test'
import { BRAND, TEXT, completeFirstVisit, failOnPageErrors, searchAndOpenFirst } from '../helpers.mjs'

// Journey 1 (LR3.2): first visit, drug library download, open a drug page. No sign-in, nothing written to any database.
test('first visit: welcome slides, library download, open a drug page', async ({ page }) => {
  const noErrors = failOnPageErrors(page)
  await completeFirstVisit(page)

  await page.goto('/drugs')
  await searchAndOpenFirst(page, BRAND)

  await expect(page).toHaveURL(/\/drugs\/(?!generic\/|browse|category|group)[^/?#]+/)
  await expect(page.getByText(TEXT.notAvailablePage)).toHaveCount(0)
  await expect(page.getByText(new RegExp(BRAND, 'i')).first()).toBeVisible()
  noErrors()
})
