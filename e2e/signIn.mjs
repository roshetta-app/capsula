import { spareUrlOrThrow, SPARE_REF } from './spareGuard.mjs'

export const ROBOT_EMAIL = process.env.E2E_EMAIL

// Signs the throw-away test person in by asking the SPARE database for a session with the email and password
// kept as GitHub secrets, then hands the session to the page before it loads (the same place the app keeps it).
// Google sign-in cannot be driven by a robot, so this is the only way in. Nothing here can reach live.
export async function signInRobot(context) {
  const missing = ['E2E_EMAIL', 'E2E_PASSWORD', 'E2E_SUPABASE_URL', 'E2E_SUPABASE_ANON_KEY'].filter((k) => !process.env[k])
  if (missing.length) {
    throw new Error(`Signed-in journeys need these values from the robot's secrets: ${missing.join(', ')}.`)
  }
  const base = spareUrlOrThrow(process.env.E2E_SUPABASE_URL)
  const res = await fetch(`${base}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: process.env.E2E_SUPABASE_ANON_KEY },
    body: JSON.stringify({ email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD }),
  })
  if (!res.ok) {
    throw new Error(`The spare database refused the test person's sign-in (status ${res.status}). Check the test user and the two E2E secrets.`)
  }
  const session = await res.json()
  const key = `sb-${SPARE_REF}-auth-token`
  await context.addInitScript(([k, value]) => {
    window.localStorage.setItem(k, value)
    window.localStorage.setItem('capsula_onboarded', 'true')
  }, [key, JSON.stringify(session)])
}

// A brand-new person is first sent to the profile setup screen (as in the real app). Taps "I'll do it later" if
// it shows, so the journey continues on the normal screens. Sets one flag on the fake person's own profile.
export async function skipSetupIfShown(page, expect) {
  await page.goto('/account')
  const later = page.getByRole('button', { name: /do it later/i })
  const profileTab = page.getByRole('button', { name: /^profile$/i })
  await expect(later.or(profileTab).first()).toBeVisible({ timeout: 60_000 })
  if (await later.isVisible()) {
    await later.click()
    await expect(later).toHaveCount(0, { timeout: 30_000 })
  }
}
