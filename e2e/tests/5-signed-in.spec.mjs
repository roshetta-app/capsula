import { test, expect } from '@playwright/test'
import { failOnPageErrors } from '../helpers.mjs'
import { signInRobot, ROBOT_EMAIL } from '../signIn.mjs'

// Journey 5 (LR3.3, first signed-in journey): the throw-away test person (spare database only) is signed in and
// the account settings page shows who they are and a Log out button. A brand-new person is first sent to the profile
// setup screen (as in the real app); the journey taps "I'll do it later", which sets one flag on the fake
// person's own profile on the spare. Nothing else is written, and nothing touches live.
test('signed in: the account settings page shows the test person and Log out', async ({ page, context }) => {
  const noErrors = failOnPageErrors(page)
  await signInRobot(context)

  await page.goto('/account')
  const later = page.getByRole('button', { name: /do it later/i })
  const profileTab = page.getByRole('button', { name: /^profile$/i })
  try {
    // A new person lands on the setup screen first; one who skipped it before lands on the Profile tab.
    await expect(later.or(profileTab).first()).toBeVisible({ timeout: 60_000 })
    if (await later.isVisible()) {
      await later.click()
      await expect(later).toHaveCount(0, { timeout: 30_000 })
    }
    // /account is the Profile tab; the email and Log out live on the settings page (/account/settings).
    await page.goto('/account/settings')
    await expect(page.getByText(ROBOT_EMAIL).first()).toBeVisible({ timeout: 60_000 })
    await expect(page.getByRole('button', { name: /log out/i }).first()).toBeVisible()
  } catch (e) {
    const buttons = (await page.getByRole('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
    console.log(`SIGNED-IN JOURNEY FAILED at ${page.url()}. Buttons on screen:\n${buttons.slice(0, 25).join('\n')}`)
    throw e
  }
  noErrors()
})
