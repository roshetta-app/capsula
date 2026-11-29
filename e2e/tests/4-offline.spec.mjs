import { test, expect } from '@playwright/test'
import { BRAND, TEXT, completeFirstVisit, searchAndOpenFirst } from '../helpers.mjs'

// Journey 4 (LR3.4): open once online, switch the internet off, open again, then switch it back on.
// What the app does (seen on the test copy 2026-11-29): offline browsing is a PRO feature. A free person who is
// offline gets a full-screen message ("You're offline ... Upgrade to Pro for offline access") that covers the
// screen. So this journey proves: the app still opens with no internet (the shell comes from the phone), the
// message shows, and everything works again when the internet returns. Offline browsing as a Pro person needs a
// Pro test account (plan LR3.3) and is still a phone check (workflow, section 4 row 6).
test('free visitor offline sees the Pro message, and the app works again when back online', async ({ page, context }) => {
  await completeFirstVisit(page)

  // Wait until the service worker is active, then reload once online so this page is controlled by it.
  const workerReady = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 'no service worker support'
    const timeout = new Promise((resolve) => setTimeout(() => resolve('no service worker became active in 30 s'), 30_000))
    return Promise.race([navigator.serviceWorker.ready.then(() => 'ready'), timeout])
  })
  expect(workerReady).toBe('ready')
  await page.reload()
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 30_000 })
    .toBe(true)
  // The shell copy is written at install; give it a moment to finish.
  await page.waitForTimeout(3000)

  await context.setOffline(true)
  try {
    // Open again with no internet: the page itself must come from the phone, and the Pro message shows.
    await page.goto('/drugs')
    await expect(page.getByText(/you.?re offline/i).first()).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(/upgrade to pro for offline access/i)).toBeVisible()
    await expect(page.getByText(TEXT.start)).toHaveCount(0)
  } finally {
    await context.setOffline(false)
  }

  // Back online: the message goes, and a search opens a drug page again.
  await page.goto('/drugs')
  await expect(page.getByText(/you.?re offline/i)).toHaveCount(0, { timeout: 30_000 })
  await searchAndOpenFirst(page, BRAND)
  await expect(page).toHaveURL(/\/drugs\/(?!generic\/|browse|category|group)[^/?#]+/)
  await expect(page.getByText(TEXT.notAvailablePage)).toHaveCount(0)
})
