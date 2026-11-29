/**
 * src/components/admin/ReleaseRecordModal.jsx
 * Release records step 2 (2026-11-29)
 *
 * The full, editable internal record for one release. Opened from the timeline on the
 * Releases page, either for a saved record or for a new one (optionally pre-filled from a
 * public release entry that has no record yet).
 *
 * Props
 *   record     saved record, or null for a new one
 *   prefill    form values to start a new record with (ignored when `record` is given)
 *   releases   all public release entries (for the "public entry" picker)
 *   onClose    close without saving
 *   onSaved    called after a successful save (the page closes this and reloads)
 *   onChanged  called after "Mark as proven" (the page reloads, this stays open)
 *   onDelete   called with the record when the person asks to delete it
 */

import { useState } from 'react'
import { Copy, Check, BadgeCheck } from 'lucide-react'
import Modal from './Modal'
import {
  PLATFORMS, CHECK_STATES, LIMITS,
  emptyRecordForm, recordToForm, formToPayload, validateRecordForm,
  canMarkProven, recordToMarkdown,
} from '../../lib/releaseRecords'
import { createReleaseRecord, updateReleaseRecord, markReleaseRecordProven } from '../../lib/adminQueries'

async function copyText(textToCopy) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(textToCopy)
      return true
    }
  } catch {
    // fall through to the older way
  }
  try {
    const area = document.createElement('textarea')
    area.value = textToCopy
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

const CHECK_LABELS = { pending: 'Open', passed: 'Passed', problem: 'Problem' }

export default function ReleaseRecordModal({ record, prefill, releases, onClose, onSaved, onChanged, onDelete }) {
  const initialForm = record ? recordToForm(record) : emptyRecordForm(prefill ?? {})
  const [saved, setSaved]     = useState(record)
  const [form, setForm]       = useState(initialForm)
  const [baseline, setBaseline] = useState(JSON.stringify(initialForm))
  const [errors, setErrors]   = useState({})
  const [saving, setSaving]   = useState(false)
  const [saveError, setSaveError] = useState('')
  const [copied, setCopied]   = useState(false)
  const [proving, setProving] = useState(false)

  const dirty = JSON.stringify(form) !== baseline
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }))
  const linked = (releases ?? []).find(r => r.id === form.release_id) ?? null
  const platformReleases = (releases ?? []).filter(r => r.platform === form.platform)
  const alreadyProven = !!(saved && saved.proven_at)
  const canProve = !!saved && !alreadyProven && canMarkProven(saved) && !dirty

  async function handleSave() {
    const result = validateRecordForm(form)
    setErrors(result.errors)
    setSaveError('')
    if (!result.ok) return
    setSaving(true)
    const payload = formToPayload(form)
    const { error } = saved
      ? await updateReleaseRecord(saved.id, payload)
      : await createReleaseRecord(payload)
    setSaving(false)
    if (error) {
      setSaveError(
        error.code === '23505'
          ? 'A record with this name already exists for this platform.'
          : `Could not save: ${error.message ?? 'unknown problem'}`
      )
      return
    }
    onSaved()
  }

  async function handleCopy() {
    const base = { ...(saved ?? {}), ...formToPayload(form) }
    const ok = await copyText(recordToMarkdown(base, linked))
    setCopied(ok)
    if (ok) setTimeout(() => setCopied(false), 2000)
    else setSaveError('Could not copy. Your browser blocked it.')
  }

  async function handleProven() {
    if (!saved) return
    setProving(true)
    setSaveError('')
    const { data, error } = await markReleaseRecordProven(saved.id, `${saved.platform} ${saved.release_name}`)
    setProving(false)
    if (error) {
      setSaveError(error.message ?? 'Could not mark as proven.')
      return
    }
    setSaved(data)
    setBaseline(JSON.stringify(recordToForm(data)))
    onChanged()
  }

  const title = saved ? `Release record: ${saved.release_name}` : 'New release record'

  return (
    <Modal isOpen onClose={onClose} title={title} size="lg">
      <div style={styles.body}>
        <div style={styles.sectionTitle}>Release</div>
        <div style={styles.grid}>
          <Field label="Platform" error={errors.platform}>
            <select value={form.platform} onChange={e => setForm(f => ({ ...f, platform: e.target.value, release_id: '' }))} style={styles.input}>
              {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </Field>
          <Field label="Release name" error={errors.release_name}>
            <input type="text" value={form.release_name} onChange={set('release_name')} placeholder="release-20261129-0217" style={styles.input} />
          </Field>
          <Field label="Version (commit)" error={errors.commit_sha}>
            <input type="text" value={form.commit_sha} onChange={set('commit_sha')} placeholder="59d4bb5" style={styles.input} />
          </Field>
          <Field label="Previous release (way back)" error={errors.previous_release_name}>
            <input type="text" value={form.previous_release_name} onChange={set('previous_release_name')} placeholder="release-baseline" style={styles.input} />
          </Field>
        </div>
        <Field label="Public release entry (the version people see)">
          <select value={form.release_id} onChange={set('release_id')} style={styles.input}>
            <option value="">None</option>
            {platformReleases.map(r => <option key={r.id} value={r.id}>{r.version} ({r.status})</option>)}
          </select>
        </Field>

        <div style={styles.sectionTitle}>What's new</div>
        <Field label={`Summary (${form.summary.length}/${LIMITS.summary})`} error={errors.summary}>
          <textarea value={form.summary} onChange={set('summary')} rows={2} style={{ ...styles.input, resize: 'vertical' }} />
        </Field>
        <Field label="Changes (one per line)">
          <textarea value={form.changes_text} onChange={set('changes_text')} rows={4} style={{ ...styles.input, resize: 'vertical' }} />
        </Field>

        <div style={styles.sectionTitle}>Database</div>
        <Field label="Database changes and their undo scripts">
          <textarea value={form.database_changes} onChange={set('database_changes')} rows={2} style={{ ...styles.input, resize: 'vertical' }} />
        </Field>
        <div style={styles.grid}>
          <Field label="Live database before">
            <input type="text" value={form.db_before} onChange={set('db_before')} style={styles.input} />
          </Field>
          <Field label="Live database after">
            <input type="text" value={form.db_after} onChange={set('db_after')} style={styles.input} />
          </Field>
        </div>

        <div style={styles.sectionTitle}>Checks and approval</div>
        <div style={styles.grid}>
          <Field label="Checks (passed, failed, cannot test)">
            <input type="text" value={form.checks_passed} onChange={set('checks_passed')} style={styles.input} />
          </Field>
          <Field label="Approved by">
            <input type="text" value={form.approved_by_name} onChange={set('approved_by_name')} style={styles.input} />
          </Field>
        </div>

        <div style={styles.sectionTitle}>Live checks</div>
        <div style={styles.grid3}>
          {[['live_check_now', 'Now'], ['live_check_1h', '1 hour'], ['live_check_next_day', 'Next day']].map(([key, label]) => (
            <Field key={key} label={label} error={errors[key]}>
              <select value={form[key]} onChange={set(key)} style={styles.input}>
                {CHECK_STATES.map(s => <option key={s} value={s}>{CHECK_LABELS[s]}</option>)}
              </select>
            </Field>
          ))}
        </div>
        <Field label="Live check notes">
          <textarea value={form.live_check_notes} onChange={set('live_check_notes')} rows={2} style={{ ...styles.input, resize: 'vertical' }} />
        </Field>
        <Field label="Link to the full record (optional)">
          <input type="text" value={form.record_url} onChange={set('record_url')} style={styles.input} />
        </Field>

        {saved && (
          <div style={styles.provenBox}>
            {alreadyProven ? (
              <span style={styles.provenText}><BadgeCheck size={16} /> Proven on {String(saved.proven_at).slice(0, 10)}</span>
            ) : (
              <>
                <button onClick={handleProven} disabled={!canProve || proving} style={{ ...styles.provenButton, opacity: (!canProve || proving) ? 0.5 : 1 }}>
                  {proving ? 'Saving…' : 'Mark as proven'}
                </button>
                <span style={styles.hint}>
                  {dirty ? 'Save your changes first.' : 'Needs all three live checks on Passed.'}
                </span>
              </>
            )}
          </div>
        )}

        {saveError && <div role="alert" style={styles.errorText}>{saveError}</div>}

        <div style={styles.footer}>
          {saved && (
            <button onClick={() => onDelete(saved)} style={styles.deleteButton}>Delete record</button>
          )}
          <span style={{ flex: 1 }} />
          <button onClick={handleCopy} style={styles.cancelButton}>
            {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy as markdown</>}
          </button>
          <button onClick={onClose} style={styles.cancelButton}>Close</button>
          <button onClick={handleSave} disabled={saving} style={{ ...styles.saveButton, opacity: saving ? 0.6 : 1 }}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function Field({ label, error, children }) {
  return (
    <label style={styles.fieldLabel}>
      {label}
      {children}
      {error && <span role="alert" style={styles.errorText}>{error}</span>}
    </label>
  )
}

const styles = {
  body: { display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' },
  sectionTitle: {
    fontSize: 12, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase',
    color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-body)', marginTop: 'var(--space-2)',
  },
  grid:  { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' },
  grid3: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 'var(--space-3)' },
  fieldLabel: {
    display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', fontSize: 13, fontWeight: 600,
    color: 'var(--color-text-secondary)', fontFamily: 'var(--font-body)',
  },
  input: {
    padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border)', fontSize: 14, fontFamily: 'var(--font-body)',
    color: 'var(--color-text-primary)', backgroundColor: 'var(--color-bg)',
  },
  errorText: { fontSize: 12, fontWeight: 500, color: '#dc2626', fontFamily: 'var(--font-body)' },
  hint: { fontSize: 12, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-body)' },
  provenBox: {
    display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap',
    padding: 'var(--space-3)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)',
  },
  provenText: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, fontWeight: 600, color: '#16a34a', fontFamily: 'var(--font-body)' },
  provenButton: {
    padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-sm)', border: 'none',
    backgroundColor: '#16a34a', color: '#fff', fontSize: 13, fontWeight: 600, fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
  footer: { display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginTop: 'var(--space-2)' },
  cancelButton: {
    display: 'flex', alignItems: 'center', gap: 6, padding: 'var(--space-2) var(--space-4)',
    borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', backgroundColor: 'transparent',
    color: 'var(--color-text-secondary)', fontSize: 14, fontWeight: 500, fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
  saveButton: {
    padding: 'var(--space-2) var(--space-4)', borderRadius: 'var(--radius-sm)', border: 'none',
    backgroundColor: 'var(--color-accent-solid)', color: '#fff', fontSize: 14, fontWeight: 600,
    fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
  deleteButton: {
    padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(239,68,68,0.4)',
    backgroundColor: 'transparent', color: '#dc2626', fontSize: 13, fontWeight: 500, fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
}
