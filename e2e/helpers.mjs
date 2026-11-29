import { expect } from '@playwright/test'

// Words the journeys look for, kept in one place so a text change in the app is a one-line fix here.
export const TEXT = {
  start: /let.?s get started/i,
  next: 'Next',
  allSet: 'All set!',
  notAvailablePage: "This page isn't available",
  notAvailableLink: "This link isn't available",
}

// Test drug names. They come from the public drug files (the test copy reads them until parity item P10
// is closed), so change these two if the library ever drops them.
export const BRAND = process.env.E2E_BRAND || 'panadol'
export const GENERIC = process.env.E2E_GENERIC || 'paracetamol'

// One fake shared roshetta on the TEST database (script spare_004, in the private repository). A refresh of the
// test database removes it unless the refresh runs that script again, and then this journey turns red.
export const SHARED_ROSHETTA = {
  code: process.env.E2E_SHARED_CODE || 'e2etestsharedroshetta0000000000000001',
  name: 'Fake Rx 1-A',
  drugs: [/avara/i, /rebif/i, /congestal day/i],
  note: 'FAKE TEST DATA. Advice text for screen testing only.',
  safetyLabel: 'Doses written by the author. Not checked by Capsula.',
}

// Fail a journey on any uncaught page error (a crash the person would see as a blank or broken screen).
export function failOnPageErrors(page) {
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e?.message ?? e)))
  return () => expect(errors, `Uncaught page errors:\n${errors.join('\n')}`).toEqual([])
}

// First visit as a new person: welcome slides, then the drug library download, until "All set!".
export async function completeFirstVisit(page) {
  await page.goto('/')
  await page.getByRole('button', { name: TEXT.start }).click()
  for (let i = 0; i < 3; i += 1) {
    await page.getByRole('button', { name: TEXT.next, exact: true }).click()
  }
  await expect(page.getByText(TEXT.allSet)).toBeVisible({ timeout: 150_000 })
  // The app saves "welcome done" a moment after "All set!" (a short fade), so wait for it, then for the welcome screen to go.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('capsula_onboarded')), { timeout: 30_000 })
    .toBe('true')
  await expect(page.getByText(TEXT.allSet)).toHaveCount(0, { timeout: 20_000 })
}

// Type a name in the Drugs search box and tap the first result that shows it.
export async function searchAndOpenFirst(page, name) {
  // The page has two boxes with the same hint: a hidden "sticky" bar (first in the page, off-screen until you
  // scroll) and the real one (last). Use the real one; tapping it opens the search, which removes the sticky bar.
  const box = page.getByPlaceholder(/Search (brand|generic) names/i)
  await box.last().click()
  await box.last().fill(name)
  // Result rows are buttons that contain the drug name. Tap the first one (not just any text that shows the name).
  const row = page.getByRole('button').filter({ hasText: new RegExp(name, 'i') }).first()
  await expect(row).toBeVisible()
  const before = page.url()
  await row.click()
  try {
    await page.waitForURL((u) => u.toString() !== before, { timeout: 10_000 })
  } catch {
    const buttons = (await page.getByRole('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
    console.log('TAP DID NOT OPEN A PAGE. Buttons on screen:\n' + buttons.slice(0, 25).join('\n'))
    throw new Error(`Tapping the "${name}" result did not open a page (still ${before}).`)
  }
}
