import { test, expect } from '@playwright/test'
import { failOnPageErrors } from '../helpers.mjs'
import { signInRobot, ROBOT_EMAIL } from '../signIn.mjs'

// Journey 5 (LR3.3, first signed-in journey): the throw-away test person (spare database only) is signed in and
// the Account screen shows who they are and a Log out button. Nothing is written to any database.
test('signed in: the Account screen shows the test person and Log out', async ({ page, context }) => {
  const noErrors = failOnPageErrors(page)
  await signInRobot(context)

  await page.goto('/account')
  await expect(page.getByText(ROBOT_EMAIL).first()).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: /log out/i }).first()).toBeVisible()
  noErrors()
})
