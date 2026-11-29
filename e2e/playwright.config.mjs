import { defineConfig, devices } from '@playwright/test'
import { testAddressOrThrow } from './baseUrl.mjs'

// LR3.2. One phone-sized Chrome. Journeys run one after another (they share the test copy's spare database).
export default defineConfig({
  testDir: './tests',
  timeout: 240_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'report' }]],
  outputDir: 'results',
  use: {
    baseURL: testAddressOrThrow(process.env.E2E_BASE_URL),
    ...devices['Pixel 7'],
    actionTimeout: 20_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
})
