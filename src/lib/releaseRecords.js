/**
 * src/lib/releaseRecords.js
 * Release records helpers (added 2026-11-29, release records step 2)
 *
 * Pure functions only, no data access, so every rule here can be checked on its own
 * (releaseRecords.check.js). The rules mirror the database table `release_records`
 * (script release_records_001.sql): the same length limits, the same allowed words.
 * The database stays the final judge; these checks just give a clear message before a save.
 *
 *   emptyRecordForm      a blank form, optionally pre-filled
 *   recordToForm         saved record -> form text fields
 *   formToPayload        form text fields -> what gets saved
 *   validateRecordForm   plain-words problems, if any
 *   liveCheckState       'proven' | 'problem' | 'watching' | 'pending'
 *   canMarkProven        true only when all three live checks are 'passed'
 *   latestLiveByPlatform newest live release per platform (for the banner)
 *   buildTimeline        records plus public releases without a record, newest first
 *   recordToMarkdown     the record as markdown text ("Copy as markdown")
 */

export const PLATFORMS = ['web', 'android', 'ios']
export const CHECK_STATES = ['pending', 'passed', 'problem']

export const LIMITS = {
  releaseName: 80,
  previousReleaseName: 80,
  summary: 300,
}

const SHA_RE = /^[0-9a-f]{7,40}$/

function text(v) {
  return v == null ? '' : String(v)
}

function orNull(v) {
  const t = text(v).trim()
  return t === '' ? null : t
}

export function emptyRecordForm(prefill = {}) {
  return {
    platform: 'web',
    release_id: '',
    release_name: '',
    commit_sha: '',
    previous_release_name: '',
    summary: '',
    changes_text: '',
    database_changes: '',
    db_before: '',
    db_after: '',
    checks_passed: '',
    approved_by_name: '',
    live_check_now: 'pending',
    live_check_1h: 'pending',
    live_check_next_day: 'pending',
    live_check_notes: '',
    record_url: '',
    ...prefill,
  }
}

export function recordToForm(record) {
  const r = record ?? {}
  const changes = Array.isArray(r.changes) ? r.changes.map(text) : []
  return emptyRecordForm({
    platform: r.platform ?? 'web',
    release_id: r.release_id ?? '',
    release_name: text(r.release_name),
    commit_sha: text(r.commit_sha),
    previous_release_name: text(r.previous_release_name),
    summary: text(r.summary),
    changes_text: changes.join('\n'),
    database_changes: text(r.database_changes),
    db_before: text(r.db_before),
    db_after: text(r.db_after),
    checks_passed: text(r.checks_passed),
    approved_by_name: text(r.approved_by_name),
    live_check_now: r.live_check_now ?? 'pending',
    live_check_1h: r.live_check_1h ?? 'pending',
    live_check_next_day: r.live_check_next_day ?? 'pending',
    live_check_notes: text(r.live_check_notes),
    record_url: text(r.record_url),
  })
}

/** One change per line; blank lines dropped; a leading "- " or "* " is removed. */
export function parseChanges(changesText) {
  return text(changesText)
    .split('\n')
    .map(line => line.trim().replace(/^[-*]\s+/, '').trim())
    .filter(line => line !== '')
}

export function formToPayload(form) {
  const f = form ?? {}
  return {
    platform: f.platform,
    release_id: f.release_id ? f.release_id : null,
    release_name: text(f.release_name).trim(),
    commit_sha: orNull(f.commit_sha) ? orNull(f.commit_sha).toLowerCase() : null,
    previous_release_name: orNull(f.previous_release_name),
    summary: orNull(f.summary),
    changes: parseChanges(f.changes_text),
    database_changes: orNull(f.database_changes),
    db_before: orNull(f.db_before),
    db_after: orNull(f.db_after),
    checks_passed: orNull(f.checks_passed),
    approved_by_name: orNull(f.approved_by_name),
    live_check_now: f.live_check_now,
    live_check_1h: f.live_check_1h,
    live_check_next_day: f.live_check_next_day,
    live_check_notes: orNull(f.live_check_notes),
    record_url: orNull(f.record_url),
  }
}

/** Returns { ok, errors } where errors is { fieldName: 'plain words' }. */
export function validateRecordForm(form) {
  const f = form ?? {}
  const errors = {}

  if (!PLATFORMS.includes(f.platform)) errors.platform = 'Pick web, android or ios.'

  const name = text(f.release_name).trim()
  if (name.length < 1) errors.release_name = 'Give the release a name.'
  else if (name.length > LIMITS.releaseName) errors.release_name = `Name is too long (most ${LIMITS.releaseName} characters).`

  if (text(f.previous_release_name).trim().length > LIMITS.previousReleaseName) {
    errors.previous_release_name = `Too long (most ${LIMITS.previousReleaseName} characters).`
  }

  if (text(f.summary).trim().length > LIMITS.summary) {
    errors.summary = `Summary is too long (most ${LIMITS.summary} characters). Put the detail in the change list.`
  }

  const sha = text(f.commit_sha).trim().toLowerCase()
  if (sha !== '' && !SHA_RE.test(sha)) {
    errors.commit_sha = 'The version must be 7 to 40 letters a-f and digits.'
  }

  for (const key of ['live_check_now', 'live_check_1h', 'live_check_next_day']) {
    if (!CHECK_STATES.includes(f[key])) errors[key] = 'Pick pending, passed or problem.'
  }

  return { ok: Object.keys(errors).length === 0, errors }
}

export function canMarkProven(record) {
  const r = record ?? {}
  // v3.16: only the "now" check is used. The 1 hour and next day columns stay in the table (old records) but no longer count, unless one says problem.
  return r.live_check_now === 'passed' && r.live_check_1h !== 'problem' && r.live_check_next_day !== 'problem'
}

export function liveCheckState(record) {
  const r = record ?? {}
  const states = [r.live_check_now, r.live_check_1h, r.live_check_next_day]
  if (states.includes('problem')) return 'problem'
  if (r.proven_at && canMarkProven(r)) return 'proven'
  if (states.includes('passed')) return 'watching'
  return 'pending'
}

function dateOf(release, record) {
  return (release && (release.released_at || release.created_at)) || (record && record.created_at) || null
}

/** Newest release with status 'live' for each platform. Returns { web, android, ios } (null when none). */
export function latestLiveByPlatform(releases) {
  const out = { web: null, android: null, ios: null }
  for (const rel of releases ?? []) {
    if (rel.status !== 'live' || !(rel.platform in out)) continue
    const current = out[rel.platform]
    const a = dateOf(rel, null) ?? ''
    const b = current ? dateOf(current, null) ?? '' : ''
    if (!current || a > b) out[rel.platform] = rel
  }
  return out
}

/**
 * Records first, then public releases that have no record yet. Newest first.
 * Item: { key, kind: 'record'|'release_only', platform, name, date, record, release }
 */
export function buildTimeline(records, releases, platform = 'all') {
  const releaseById = new Map((releases ?? []).map(r => [r.id, r]))
  const recordedReleaseIds = new Set()
  const items = []

  for (const rec of records ?? []) {
    const rel = rec.release_id ? releaseById.get(rec.release_id) ?? null : null
    if (rec.release_id) recordedReleaseIds.add(rec.release_id)
    items.push({
      key: `record:${rec.id}`,
      kind: 'record',
      platform: rec.platform,
      name: rec.release_name,
      date: dateOf(rel, rec),
      record: rec,
      release: rel,
    })
  }

  for (const rel of releases ?? []) {
    if (recordedReleaseIds.has(rel.id)) continue
    items.push({
      key: `release:${rel.id}`,
      kind: 'release_only',
      platform: rel.platform,
      name: rel.version,
      date: dateOf(rel, null),
      record: null,
      release: rel,
    })
  }

  const filtered = platform === 'all' ? items : items.filter(i => i.platform === platform)
  return filtered.sort((a, b) => text(b.date).localeCompare(text(a.date)))
}

function day(iso) {
  return iso ? String(iso).slice(0, 10) : 'unknown'
}

function line(label, value) {
  const v = text(value).trim()
  return `- ${label}: ${v === '' ? 'not recorded' : v}`
}

const CHECK_WORDS = { pending: 'open', passed: 'PASSED', problem: 'PROBLEM' }

export function recordToMarkdown(record, release = null) {
  const r = record ?? {}
  const changes = Array.isArray(r.changes) ? r.changes : []
  const lines = []
  lines.push(`# Release record: ${text(r.release_name)}`)
  lines.push('')
  lines.push(line('Platform', r.platform))
  lines.push(line('Date', day(dateOf(release, r))))
  lines.push(line('Version', r.commit_sha))
  lines.push(line('Previous release (way back)', r.previous_release_name))
  if (release && release.version) lines.push(line('Public release entry', `${release.platform} ${release.version}`))
  lines.push('')
  lines.push("## What's new")
  lines.push('')
  lines.push(text(r.summary).trim() === '' ? 'No summary recorded.' : text(r.summary).trim())
  if (changes.length > 0) {
    lines.push('')
    for (const c of changes) lines.push(`- ${text(c)}`)
  }
  lines.push('')
  lines.push('## Database')
  lines.push('')
  lines.push(line('Database changes and their undo scripts', r.database_changes))
  lines.push(line('Live database before', r.db_before))
  lines.push(line('Live database after', r.db_after))
  lines.push('')
  lines.push('## Checks and approval')
  lines.push('')
  lines.push(line('Checks', r.checks_passed))
  lines.push(line('Approved by', r.approved_by_name))
  lines.push('')
  lines.push('## Live checks')
  lines.push('')
  lines.push(`- Now: ${CHECK_WORDS[r.live_check_now] ?? 'open'}`)
  if (text(r.live_check_notes).trim() !== '') lines.push(`- Notes: ${text(r.live_check_notes).trim()}`)
  lines.push(`- Proven: ${r.proven_at ? `yes, ${day(r.proven_at)}` : 'not yet'}`)
  if (text(r.record_url).trim() !== '') {
    lines.push('')
    lines.push(`Full record: ${text(r.record_url).trim()}`)
  }
  lines.push('')
  return lines.join('\n')
}
