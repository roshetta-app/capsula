// LR3.2: the browser journeys may only be pointed at a test address, never at the live app.
import test from 'node:test'
import assert from 'node:assert/strict'
import { testAddressOrThrow } from '../e2e/baseUrl.mjs'

test('accepts the test copy and other preview addresses, trailing slash removed', () => {
  assert.equal(testAddressOrThrow('https://preview-next.capsula-app.pages.dev'), 'https://preview-next.capsula-app.pages.dev')
  assert.equal(testAddressOrThrow('https://preview-hotfix.capsula-app.pages.dev/'), 'https://preview-hotfix.capsula-app.pages.dev')
})

test('refuses the live address, other hosts, plain http, paths and empty values', () => {
  for (const bad of [
    'https://capsula-app.pages.dev',
    'https://main.capsula-app.pages.dev',
    'http://preview-next.capsula-app.pages.dev',
    'https://preview-next.capsula-app.pages.dev.evil.com',
    'https://evil.com/preview-next.capsula-app.pages.dev',
    'https://preview-next.capsula-app.pages.dev/drugs',
    'https://preview-.capsula-app.pages.dev',
    '', undefined, null,
  ]) {
    assert.throws(() => testAddressOrThrow(bad), /test address/, String(bad))
  }
})
