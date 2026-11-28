// LR2.2 checks for scripts/preview-guard.mjs: no network, a small fake "dist" folder stands in for a build.
// Run: npm run check:all   (or: node --test scripts/preview-guard.check.mjs)
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { previewHostFor, checkPreviewDist } from './preview-guard.mjs'

const LIVE = 'https://livelivelive.supabase.co'
const SPARE = 'https://sparesparespare.supabase.co'

function fakeDist(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-guard-'))
  for (const [name, text] of Object.entries(files)) {
    const full = path.join(dir, name)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, text, 'utf8')
  }
  return dir
}

test('a branch name becomes the test address', () => {
  assert.equal(previewHostFor('preview-sign-in'), 'https://preview-sign-in.capsula-app.pages.dev')
  assert.equal(previewHostFor('preview-a'), 'https://preview-a.capsula-app.pages.dev')
})

test('only names that start with preview-, use small letters, digits and hyphens, and are at most 28 characters are accepted', () => {
  for (const bad of ['main', 'Preview-x', 'preview_x', 'preview/x', 'feature-x', 'preview-', '', 'preview-' + 'a'.repeat(21), 'preview-x.y', ' preview-x']) {
    assert.throws(() => previewHostFor(bad), /test address|branch/i, `should refuse "${bad}"`)
  }
  assert.doesNotThrow(() => previewHostFor('preview-' + 'a'.repeat(20)))
})

test('a build that uses the spare and never names the live server passes', () => {
  const dir = fakeDist({ 'assets/app.js': `const u="${SPARE}"`, 'index.html': '<div id="root"></div>' })
  assert.deepEqual(checkPreviewDist(dir, { liveUrl: LIVE, previewUrl: SPARE }), [])
})

test('a build that contains the live server address is stopped', () => {
  const dir = fakeDist({ 'assets/app.js': `const a="${SPARE}";const b="${LIVE}"` })
  const problems = checkPreviewDist(dir, { liveUrl: LIVE, previewUrl: SPARE })
  assert.equal(problems.length, 1)
  assert.match(problems[0], /live/i)
  assert.match(problems[0], /assets\/app\.js/)
})

test('the live address inside the service worker file alone is allowed (it only reports taps on notifications)', () => {
  const dir = fakeDist({ 'assets/app.js': `const a="${SPARE}"`, 'sw.js': `const U="${LIVE}"` })
  assert.deepEqual(checkPreviewDist(dir, { liveUrl: LIVE, previewUrl: SPARE }), [])
})

test('a build that does not contain the spare address is stopped (it was not built for the spare)', () => {
  const dir = fakeDist({ 'assets/app.js': 'const a="nothing"' })
  const problems = checkPreviewDist(dir, { liveUrl: LIVE, previewUrl: SPARE })
  assert.equal(problems.length, 1)
  assert.match(problems[0], /spare|test database/i)
})

test('missing or identical settings are stopped before anything is read', () => {
  const dir = fakeDist({ 'assets/app.js': `const a="${SPARE}"` })
  assert.ok(checkPreviewDist(dir, { liveUrl: '', previewUrl: SPARE }).length > 0)
  assert.ok(checkPreviewDist(dir, { liveUrl: LIVE, previewUrl: '' }).length > 0)
  assert.ok(checkPreviewDist(dir, { liveUrl: SPARE, previewUrl: SPARE }).length > 0)
})

test('addresses are compared without the closing slash and case', () => {
  const dir = fakeDist({ 'assets/app.js': `const a="${SPARE}";const b="HTTPS://LIVELIVELIVE.supabase.co/rest/v1"` })
  const problems = checkPreviewDist(dir, { liveUrl: LIVE + '/', previewUrl: SPARE + '/' })
  assert.equal(problems.length, 1)
})

test('a folder that does not exist is a problem, not a pass', () => {
  assert.ok(checkPreviewDist(path.join(os.tmpdir(), 'no-such-folder-xyz'), { liveUrl: LIVE, previewUrl: SPARE }).length > 0)
})
