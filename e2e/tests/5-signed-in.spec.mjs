import { test, expect } from '@playwright/test'
import { failOnPageErrors } from '../helpers.mjs'
import { signInRobot, ROBOT_EMAIL } from '../signIn.mjs'

// Journey 5 (LR3.3, first signed-in journey): the throw-away test person (spare database only) is signed in and
// the Account screen shows who they are and a Log out button. A brand-new person is first sent to the profile
// setup screen (as in the real app); the journey taps "I'll do it later", which sets one flag on the fake
// person's own profile on the spare. Nothing else is written, and nothing touches live.
test('signed in: the Account screen shows the test person and Log out', async ({ page, context }) => {
  const noErrors = failOnPageErrors(page)
  await signInRobot(context)

  await page.goto('/account')
  const later = page.getByRole('button', { name: /do it later/i })
  const email = page.getByText(ROBOT_EMAIL).first()
  try {
    // A new person lands on the setup screen first; one who skipped it before lands on Account.
    await expect(later.or(email)).toBeVisible({ timeout: 60_000 })
    if (await later.isVisible()) {
      await later.click()
      await expect(later).toHaveCount(0, { timeout: 30_000 })
      await page.goto('/account')
    }
    await expect(email).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('button', { name: /log out/i }).first()).toBeVisible()
  } catch (e) {
    const buttons = (await page.getByRole('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
    console.log(`SIGNED-IN JOURNEY FAILED at ${page.url()}. Buttons on screen:\n${buttons.slice(0, 25).join('\n')}`)
    throw e
  }
  noErrors()
})
