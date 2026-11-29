import { test, expect } from '@playwright/test'
import { BRAND, TEXT, completeFirstVisit, searchAndOpenFirst } from '../helpers.mjs'

// Journey 4 (LR3.4): open once online, switch the internet off, open again, then search and open a saved drug.
// What it proves: the service worker keeps the app shell, and the drug library downloaded on the first visit is
// read from the phone. No sign-in, read-only. A real phone can still differ (see the workflow, section 4 row 6).
test('after one online visit, the app opens offline and a saved drug page opens', async ({ page, context }) => {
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
    // Open again with no internet: the page itself must come from the phone.
    await page.goto('/drugs')
    await expect(page.getByPlaceholder(/Search (brand|generic) names/i).last()).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(TEXT.start)).toHaveCount(0)

    // Say what sits on top of the search box (a banner or overlay would block the tap), then search.
    const blocker = await page.evaluate(() => {
      const boxes = document.querySelectorAll('input[placeholder*="Search"]')
      const box = boxes[boxes.length - 1]
      if (!box) return 'no search box'
      const r = box.getBoundingClientRect()
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      if (!top) return 'nothing at that point'
      if (top === box) return 'the search box itself (nothing blocks it)'
      return `${top.tagName} class="${top.className}" text="${(top.innerText || '').replace(/\s+/g, ' ').slice(0, 160)}"`
    })
    console.log('OFFLINE: element on top of the search box: ' + blocker)
    console.log('OFFLINE: page text: ' + (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400))

    // Search a saved drug and open its page, still offline.
    await searchAndOpenFirst(page, BRAND)
    await expect(page).toHaveURL(/\/drugs\/(?!generic\/|browse|category|group)[^/?#]+/)
    await expect(page.getByText(TEXT.notAvailablePage)).toHaveCount(0)
    await expect(page.getByText(new RegExp(BRAND, 'i')).first()).toBeVisible()
  } finally {
    await context.setOffline(false)
  }
})
