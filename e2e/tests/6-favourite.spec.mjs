import { test, expect } from '@playwright/test'
import { BRAND, failOnPageErrors, searchAndOpenFirst } from '../helpers.mjs'
import { signInRobot, skipSetupIfShown } from '../signIn.mjs'

// Journey 6 (LR3.3, step 2): the throw-away test person (spare database only) favourites a drug, finds it in
// Favourites under Drugs, and takes it out again, so the fake person is left as it was found.
test('signed in: favourite a drug, see it in Favourites, remove it', async ({ page, context }) => {
  const noErrors = failOnPageErrors(page)
  await signInRobot(context)
  await skipSetupIfShown(page, expect)

  await page.goto('/drugs')
  await searchAndOpenFirst(page, BRAND)
  const drugUrl = page.url()
  const add = page.getByRole('button', { name: 'Add to favourites' }).first()
  const remove = page.getByRole('button', { name: 'Remove from favourites' }).first()
  try {
    // A leftover from an earlier run is cleared first, so the journey always starts from "not a favourite".
    await expect(add.or(remove).first()).toBeVisible({ timeout: 60_000 })
    if (await remove.isVisible()) {
      await remove.click()
      await expect(add).toBeVisible({ timeout: 30_000 })
    }
    await add.click()
    await expect(remove).toBeVisible({ timeout: 30_000 })

    await page.goto('/favourites')
    // The Topics / Drugs switch on this screen is a row of radio buttons, not tabs or plain buttons.
    await page.getByRole('radio', { name: /^drugs/i }).first().click()
    await expect(page.getByText(new RegExp(BRAND, 'i')).first()).toBeVisible({ timeout: 60_000 })
  } catch (e) {
    const buttons = (await page.getByRole('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
    console.log(`FAVOURITE JOURNEY FAILED at ${page.url()}. Buttons on screen:\n${buttons.slice(0, 25).join('\n')}`)
    throw e
  } finally {
    // Always leave the fake person with no favourite from this journey.
    try {
      await page.goto(drugUrl)
      const still = page.getByRole('button', { name: 'Remove from favourites' }).first()
      if (await still.isVisible({ timeout: 15_000 })) {
        await still.click()
        await expect(page.getByRole('button', { name: 'Add to favourites' }).first()).toBeVisible({ timeout: 30_000 })
      }
    } catch (cleanupError) {
      console.log(`Clean-up of the test favourite did not finish: ${cleanupError.message}`)
    }
  }
  noErrors()
})
