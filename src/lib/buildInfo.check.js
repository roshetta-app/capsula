import test from 'node:test'
import assert from 'node:assert/strict'
import { makeBuildInfo, BUILD } from './buildInfo.js'

test('test copy shows TEST COPY and the short commit', () => {
  const b = makeBuildInfo('test', '59D4BB5539300AB7B5A4D34FD8945A16C64D64D0')
  assert.equal(b.env, 'test')
  assert.equal(b.sha, '59d4bb5')
  assert.equal(b.text, 'TEST COPY · build 59d4bb5')
})

test('live shows only the build, never the word TEST', () => {
  const b = makeBuildInfo('live', '59d4bb5539300ab7b5a4d34fd8945a16c64d64d0')
  assert.equal(b.env, 'live')
  assert.equal(b.text, 'Build 59d4bb5')
  assert.ok(!b.text.includes('TEST'))
})

test('missing or odd values fail safe', () => {
  assert.equal(makeBuildInfo(undefined, undefined).text, 'Local build')
  assert.equal(makeBuildInfo('', '').env, 'local')
  assert.equal(makeBuildInfo('staging', 'abc').env, 'local')
  assert.equal(makeBuildInfo('live', '').text, 'Build unknown')
  assert.equal(makeBuildInfo('test', '').text, 'TEST COPY')
  assert.equal(makeBuildInfo('live', 'zz--!!').text, 'Build unknown')
})

test('a plain node run (no build values) is a local build', () => {
  assert.equal(BUILD.env, 'local')
})
