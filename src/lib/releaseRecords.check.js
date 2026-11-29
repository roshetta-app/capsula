import test from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyRecordForm, recordToForm, formToPayload, parseChanges, validateRecordForm,
  canMarkProven, liveCheckState, latestLiveByPlatform, buildTimeline, recordToMarkdown,
} from './releaseRecords.js'

const goodForm = () => emptyRecordForm({ release_name: 'release-20261129-0217', commit_sha: '59d4bb5' })

test('a blank form is not valid until it has a name', () => {
  const r = validateRecordForm(emptyRecordForm())
  assert.equal(r.ok, false)
  assert.ok(r.errors.release_name)
  assert.equal(validateRecordForm(goodForm()).ok, true)
})

test('name, summary, previous name and version follow the database limits', () => {
  assert.ok(validateRecordForm({ ...goodForm(), release_name: 'x'.repeat(81) }).errors.release_name)
  assert.equal(validateRecordForm({ ...goodForm(), release_name: 'x'.repeat(80) }).ok, true)
  assert.ok(validateRecordForm({ ...goodForm(), release_name: '   ' }).errors.release_name)
  assert.ok(validateRecordForm({ ...goodForm(), summary: 'x'.repeat(301) }).errors.summary)
  assert.equal(validateRecordForm({ ...goodForm(), summary: 'x'.repeat(300) }).ok, true)
  assert.ok(validateRecordForm({ ...goodForm(), previous_release_name: 'x'.repeat(81) }).errors.previous_release_name)
  assert.ok(validateRecordForm({ ...goodForm(), commit_sha: 'abc12' }).errors.commit_sha)
  assert.ok(validateRecordForm({ ...goodForm(), commit_sha: 'zzzzzzz' }).errors.commit_sha)
  assert.equal(validateRecordForm({ ...goodForm(), commit_sha: '59D4BB5' }).ok, true)
  assert.equal(validateRecordForm({ ...goodForm(), commit_sha: '' }).ok, true)
})

test('platform and live check words are limited to the allowed ones', () => {
  assert.ok(validateRecordForm({ ...goodForm(), platform: 'desktop' }).errors.platform)
  assert.ok(validateRecordForm({ ...goodForm(), live_check_1h: 'done' }).errors.live_check_1h)
})

test('changes are one per line, blank lines and bullet marks removed', () => {
  assert.deepEqual(parseChanges('- one\n\n* two \n  three  \n'), ['one', 'two', 'three'])
  assert.deepEqual(parseChanges(''), [])
  assert.deepEqual(parseChanges(null), [])
})

test('saving turns empty text into nothing and the version into lower case', () => {
  const p = formToPayload({ ...goodForm(), commit_sha: ' 59D4BB5 ', summary: '  ', changes_text: 'a\nb', release_id: '' })
  assert.equal(p.commit_sha, '59d4bb5')
  assert.equal(p.summary, null)
  assert.equal(p.release_id, null)
  assert.deepEqual(p.changes, ['a', 'b'])
  assert.equal(p.release_name, 'release-20261129-0217')
})

test('opening a saved record and saving it again changes nothing', () => {
  const saved = {
    platform: 'web', release_id: 'r1', release_name: 'n', commit_sha: 'abcdef1', previous_release_name: 'p',
    summary: 's', changes: ['a', 'b'], database_changes: 'none', db_before: '1', db_after: '2',
    checks_passed: '9 of 9', approved_by_name: 'Omar', live_check_now: 'passed', live_check_1h: 'pending',
    live_check_next_day: 'problem', live_check_notes: 'x', record_url: 'https://e.example',
  }
  assert.deepEqual(formToPayload(recordToForm(saved)), saved)
})

test('proven needs the live check passed; an old problem still blocks', () => {
  assert.equal(canMarkProven({ live_check_now: 'passed', live_check_1h: 'passed', live_check_next_day: 'passed' }), true)
  assert.equal(canMarkProven({ live_check_now: 'passed', live_check_1h: 'pending', live_check_next_day: 'pending' }), true)
  assert.equal(canMarkProven({ live_check_now: 'pending', live_check_1h: 'passed', live_check_next_day: 'passed' }), false)
  assert.equal(canMarkProven({ live_check_now: 'passed', live_check_1h: 'problem', live_check_next_day: 'passed' }), false)
  assert.equal(canMarkProven(null), false)
})

test('live check state: problem beats everything, proven needs the time stamp', () => {
  const all = { live_check_now: 'passed', live_check_1h: 'passed', live_check_next_day: 'passed' }
  assert.equal(liveCheckState({ ...all, proven_at: '2026-11-30T00:00:00Z' }), 'proven')
  assert.equal(liveCheckState(all), 'watching')
  assert.equal(liveCheckState({ ...all, live_check_1h: 'problem', proven_at: '2026-11-30T00:00:00Z' }), 'problem')
  assert.equal(liveCheckState({ live_check_now: 'pending', live_check_1h: 'pending', live_check_next_day: 'pending' }), 'pending')
  assert.equal(liveCheckState({ live_check_now: 'passed', live_check_1h: 'pending', live_check_next_day: 'pending' }), 'watching')
})

const rel = (id, platform, version, status, released_at) => ({ id, platform, version, status, released_at, created_at: released_at })

test('banner takes the newest live release per platform and ignores the rest', () => {
  const out = latestLiveByPlatform([
    rel('1', 'web', '1', 'live', '2026-11-01T00:00:00Z'),
    rel('2', 'web', '2', 'live', '2026-11-20T00:00:00Z'),
    rel('3', 'web', '3', 'blocked', '2026-11-28T00:00:00Z'),
    rel('4', 'android', '5', 'deprecated', '2026-11-10T00:00:00Z'),
  ])
  assert.equal(out.web.id, '2')
  assert.equal(out.android, null)
  assert.equal(out.ios, null)
  assert.deepEqual(latestLiveByPlatform(undefined), { web: null, android: null, ios: null })
})

test('timeline: records and unrecorded releases together, newest first, no double entries', () => {
  const releases = [rel('r1', 'web', 'v1', 'live', '2026-11-01T00:00:00Z'), rel('r2', 'web', 'v2', 'live', '2026-11-20T00:00:00Z'), rel('r3', 'android', 'a1', 'live', '2026-11-10T00:00:00Z')]
  const records = [
    { id: 'c1', platform: 'web', release_name: 'release-baseline', release_id: 'r1', created_at: '2026-11-29T00:00:00Z' },
    { id: 'c2', platform: 'web', release_name: 'old-no-link', release_id: null, created_at: '2026-11-15T00:00:00Z' },
  ]
  const all = buildTimeline(records, releases)
  assert.deepEqual(all.map(i => i.key), ['release:r2', 'record:c2', 'release:r3', 'record:c1'])
  assert.equal(all.find(i => i.key === 'record:c1').release.id, 'r1')
  assert.equal(all.find(i => i.key === 'release:r2').kind, 'release_only')
  assert.deepEqual(buildTimeline(records, releases, 'android').map(i => i.key), ['release:r3'])
  assert.deepEqual(buildTimeline(undefined, undefined), [])
})

test('markdown holds every part and says "not recorded" for gaps', () => {
  const md = recordToMarkdown({
    platform: 'web', release_name: 'release-20261129-0217', commit_sha: '59d4bb5', previous_release_name: 'release-baseline',
    summary: 'My roshettas page redesigned.', changes: ['Header tinted', 'Logo bar gone'], database_changes: 'none',
    db_before: null, db_after: null, checks_passed: '9 of 9', approved_by_name: 'Omar',
    live_check_now: 'passed', live_check_1h: 'passed', live_check_next_day: 'pending', live_check_notes: null,
    proven_at: null, record_url: null, created_at: '2026-11-29T01:00:00Z',
  })
  assert.ok(md.startsWith('# Release record: release-20261129-0217'))
  assert.ok(md.includes('- Version: 59d4bb5'))
  assert.ok(md.includes('- Date: 2026-11-29'))
  assert.ok(md.includes('- Header tinted'))
  assert.ok(md.includes('- Live database before: not recorded'))
  assert.ok(md.includes('- Now: PASSED'))
  assert.ok(!md.includes('Next day') && !md.includes('1 hour'))
  assert.ok(md.includes('- Proven: not yet'))
  assert.ok(!md.includes('null') && !md.includes('undefined'))
})

test('markdown of a proven record with a public entry', () => {
  const md = recordToMarkdown(
    { platform: 'android', release_name: 'a', live_check_now: 'passed', live_check_1h: 'passed', live_check_next_day: 'passed', proven_at: '2026-12-01T05:00:00Z', record_url: 'https://x.example/r', changes: [] },
    { platform: 'android', version: '4.2.0', released_at: '2026-11-30T00:00:00Z' },
  )
  assert.ok(md.includes('- Proven: yes, 2026-12-01'))
  assert.ok(md.includes('- Public release entry: android 4.2.0'))
  assert.ok(md.includes('- Date: 2026-11-30'))
  assert.ok(md.includes('Full record: https://x.example/r'))
  assert.ok(md.includes('No summary recorded.'))
})
