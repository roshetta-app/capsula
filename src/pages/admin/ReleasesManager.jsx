/**
 * src/pages/admin/ReleasesManager.jsx
 * App Gate System — Phase 1 Step 2b; rebuilt as the Releases page 2026-11-29
 * (release records step 2).
 *
 * Top to bottom:
 *   1. Banner: what is live now on web and on the phone app, and which build this CMS is.
 *   2. Timeline of releases. Each entry opens its full, editable internal record
 *      (ReleaseRecordModal, table release_records) and can be copied as markdown.
 *   3. Force Update, in its own marked section: the public release list and the
 *      minimum-supported controls. Setting a minimum is what turns on Force Update for
 *      anyone below it, so it sits behind ConfirmModal. This logic is unchanged.
 *
 * If the release_records table is not on the database yet (live, until its database step),
 * the page says so and the banner and Force Update keep working.
 */

import { useState, useEffect, useCallback } from 'react'
import { Plus, ShieldAlert, ChevronRight } from 'lucide-react'
import AdminPageHeader from '../../components/admin/AdminPageHeader'
import Modal from '../../components/admin/Modal'
import ConfirmModal from '../../components/admin/ConfirmModal'
import ReleaseRecordModal from '../../components/admin/ReleaseRecordModal'
import { BUILD } from '../../lib/buildInfo'
import { buildTimeline, latestLiveByPlatform, liveCheckState } from '../../lib/releaseRecords'
import {
  listReleases,
  createRelease,
  setMinimumSupported,
  clearMinimumSupported,
  getForceUpdateGate,
  createGate,
  updateGate,
  listReleaseRecords,
  deleteReleaseRecord,
} from '../../lib/adminQueries'

const DEFAULT_FORCE_UPDATE_TITLE = 'Update required'
const DEFAULT_FORCE_UPDATE_MESSAGE = 'A required update is available. Please update the app to continue.'

const PLATFORMS = ['web', 'android', 'ios']
const STATUS_OPTIONS = ['live', 'deprecated', 'blocked']
const PLATFORM_LABELS = { web: 'Web app', android: 'Phone app (Android)', ios: 'iPhone app' }
const STATE_LABELS = { proven: 'Proven', problem: 'Problem', watching: 'Watching', pending: 'Checks open' }

function shortDate(iso) {
  return iso ? String(iso).slice(0, 10) : 'no date'
}

export default function ReleasesManager() {
  const [releases, setReleases]           = useState([])
  const [records, setRecords]             = useState([])
  const [recordsError, setRecordsError]   = useState(null)
  const [loading, setLoading]             = useState(true)
  const [platformFilter, setPlatformFilter] = useState('all')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [confirmTarget, setConfirmTarget] = useState(null)
  const [unsetTarget, setUnsetTarget]     = useState(null)
  const [messageStep, setMessageStep]     = useState(null) // { platform, version } while the customize-message step is open
  const [messageForm, setMessageForm]     = useState({ title: '', message: '' })
  const [messageSaving, setMessageSaving] = useState(false)
  const [form, setForm]                   = useState({ platform: 'web', version: '', release_notes: '', status: 'live' })
  const [saving, setSaving]               = useState(false)
  const [editor, setEditor]               = useState(null)  // { record, prefill, id } while a release record is open
  const [deleteTarget, setDeleteTarget]   = useState(null)

  const loadReleases = useCallback(async () => {
    setLoading(true)
    const [rel, rec] = await Promise.all([listReleases({}), listReleaseRecords()])
    setReleases(rel.data)
    setRecords(rec.data)
    setRecordsError(rec.error ?? null)
    setLoading(false)
  }, [])

  useEffect(() => { loadReleases() }, [loadReleases])

  const visibleReleases = platformFilter === 'all' ? releases : releases.filter(r => r.platform === platformFilter)
  const timeline = buildTimeline(records, releases, platformFilter)
  const live = latestLiveByPlatform(releases)
  const recordsReady = !recordsError

  function openItem(item) {
    if (!recordsReady) return
    if (item.record) {
      setEditor({ id: item.key, record: item.record, prefill: null })
      return
    }
    const notes = item.release.release_notes ?? ''
    setEditor({
      id: item.key,
      record: null,
      prefill: {
        platform: item.release.platform,
        release_id: item.release.id,
        release_name: item.release.version,
        summary: notes.length <= 300 ? notes : '',
      },
    })
  }

  function openNewRecord() {
    setEditor({
      id: `new:${Date.now()}`,
      record: null,
      prefill: { platform: platformFilter === 'all' ? 'web' : platformFilter },
    })
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return
    await deleteReleaseRecord(deleteTarget.id, `${deleteTarget.platform} ${deleteTarget.release_name}`)
    setDeleteTarget(null)
    loadReleases()
  }

  async function handleCreate() {
    if (!form.version.trim()) return
    setSaving(true)
    await createRelease({
      platform:      form.platform,
      version:       form.version.trim(),
      release_notes: form.release_notes.trim() || null,
      status:        form.status,
      released_at:   new Date().toISOString(),
    })
    setSaving(false)
    setShowCreateModal(false)
    setForm({ platform: 'web', version: '', release_notes: '', status: 'live' })
    loadReleases()
  }

  async function handleConfirmMinimum() {
    if (!confirmTarget) return
    await setMinimumSupported(
      confirmTarget.id,
      confirmTarget.platform,
      `${confirmTarget.platform} ${confirmTarget.version}`
    )
    const { platform, version } = confirmTarget
    setConfirmTarget(null)
    loadReleases()

    // Offer the optional customize-message step right away, instead of
    // sending the admin to a separate Messages screen to remember later.
    const { data: existingGate } = await getForceUpdateGate(platform)
    setMessageForm({
      title:   existingGate?.title   ?? '',
      message: existingGate?.message ?? '',
    })
    setMessageStep({ platform, version, existingGateId: existingGate?.id ?? null })
  }

  async function handleConfirmUnset() {
    if (!unsetTarget) return
    await clearMinimumSupported(unsetTarget.platform, `${unsetTarget.platform} ${unsetTarget.version}`)
    setUnsetTarget(null)
    loadReleases()
  }

  function skipMessageStep() {
    setMessageStep(null)
    setMessageForm({ title: '', message: '' })
  }

  async function saveMessageStep() {
    if (!messageStep) return
    setMessageSaving(true)

    const title   = messageForm.title.trim()   || DEFAULT_FORCE_UPDATE_TITLE
    const message = messageForm.message.trim() || DEFAULT_FORCE_UPDATE_MESSAGE

    if (messageStep.existingGateId) {
      await updateGate(messageStep.existingGateId, { title, message })
    } else {
      await createGate({
        type: 'force_update',
        title,
        message,
        dismissible: false,
        active: true,
        platforms: [messageStep.platform],
      })
    }

    setMessageSaving(false)
    skipMessageStep()
  }

  const recordForRelease = (releaseId) => records.find(r => r.release_id === releaseId) ?? null

  return (
    <AdminPageHeader
      title="Releases"
      actions={
        <button onClick={() => setShowCreateModal(true)} style={styles.addButton}>
          <Plus size={15} />
          Add Release
        </button>
      }
    >
      {/* 1. Banner: what is live now */}
      <div style={styles.banner} data-testid="live-banner">
        <div style={styles.bannerCells}>
          {['web', 'android', 'ios'].filter(p => p !== 'ios' || live.ios).map(p => {
            const rel = live[p]
            const rec = rel ? recordForRelease(rel.id) : null
            return (
              <div key={p} style={styles.bannerCell}>
                <div style={styles.bannerLabel}>Live on {PLATFORM_LABELS[p]}</div>
                {loading ? (
                  <div style={styles.bannerValue}>…</div>
                ) : rel ? (
                  <>
                    <div style={styles.bannerValue}>{rel.version}</div>
                    <div style={styles.bannerSub}>
                      {shortDate(rel.released_at || rel.created_at)}
                      {rec ? ` · ${STATE_LABELS[liveCheckState(rec)]}` : ''}
                    </div>
                  </>
                ) : (
                  <div style={styles.bannerSub}>Nothing recorded</div>
                )}
              </div>
            )
          })}
        </div>
        <div style={styles.bannerBuild}>This CMS: {BUILD.text}</div>
      </div>

      {/* Platform filter tabs */}
      <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
        {['all', ...PLATFORMS].map(p => (
          <button
            key={p}
            onClick={() => setPlatformFilter(p)}
            style={styles.tab(platformFilter === p)}
          >
            {p === 'all' ? 'All' : p}
          </button>
        ))}
      </div>

      {/* 2. Timeline */}
      <section style={{ marginBottom: 'var(--space-6)' }} aria-label="Release timeline">
        <div style={styles.sectionHeader}>
          <h2 style={styles.sectionTitle}>Release timeline</h2>
          {recordsReady && (
            <button onClick={openNewRecord} style={styles.smallButton}>
              <Plus size={14} />
              New record
            </button>
          )}
        </div>

        {recordsError && (
          <div style={styles.notice} role="status">
            Release records are not on this database yet, so only the public list is shown. They appear here after the database step of the next release.
          </div>
        )}

        {loading ? (
          <div style={styles.emptyState}>Loading…</div>
        ) : timeline.length === 0 ? (
          <div style={styles.emptyState}>No releases yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {timeline.map(item => {
              const state = item.record ? liveCheckState(item.record) : null
              const summary = item.record ? item.record.summary : item.release?.release_notes
              return (
                <div
                  key={item.key}
                  role={recordsReady ? 'button' : undefined}
                  tabIndex={recordsReady ? 0 : undefined}
                  onClick={() => openItem(item)}
                  onKeyDown={e => { if (e.key === 'Enter') openItem(item) }}
                  style={{ ...styles.row, cursor: recordsReady ? 'pointer' : 'default' }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                      <span style={styles.rowTitle}>{item.name}</span>
                      <span style={styles.platformBadge}>{item.platform}</span>
                      <span style={styles.dateText}>{shortDate(item.date)}</span>
                      {state ? (
                        <span style={styles.stateBadge(state)}>{STATE_LABELS[state]}</span>
                      ) : (
                        <span style={styles.stateBadge('none')}>No record yet</span>
                      )}
                    </div>
                    {summary && <div style={styles.rowSummary}>{summary}</div>}
                  </div>
                  {recordsReady && <ChevronRight size={16} color="var(--color-text-tertiary)" />}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* 3. Force Update: its own marked section */}
      <section style={styles.forceSection} aria-label="Force Update">
        <div style={styles.forceHeader}>
          <ShieldAlert size={18} color="#dc2626" />
          <h2 style={{ ...styles.sectionTitle, color: '#dc2626' }}>Force Update</h2>
        </div>
        <div style={styles.forceNote}>
          Setting a minimum version blocks everyone below it on that platform right away, with an update screen. Use it only when an old app would break. For a web release, do not set one.
        </div>

        {loading ? (
          <div style={styles.emptyState}>Loading…</div>
        ) : visibleReleases.length === 0 ? (
          <div style={styles.emptyState}>No releases yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {visibleReleases.map(r => (
              <div key={r.id} className="cms-row-wrap" style={styles.row}>
                <div className="cms-fill-phone" style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: 14, fontFamily: 'var(--font-body)', color: 'var(--color-text-primary)' }}>
                      {r.version}
                    </span>
                    <span style={styles.platformBadge}>{r.platform}</span>
                    <span style={styles.statusBadge(r.status)}>{r.status}</span>
                    {r.is_minimum_supported && (
                      <span style={styles.minBadge}>
                        <ShieldAlert size={12} />
                        Minimum supported
                      </span>
                    )}
                  </div>
                  {r.release_notes && (
                    <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', fontFamily: 'var(--font-body)' }}>
                      {r.release_notes}
                    </div>
                  )}
                </div>

                {r.is_minimum_supported ? (
                  <button onClick={() => setUnsetTarget(r)} className="cms-push-right" style={styles.unsetMinButton}>
                    Unset minimum
                  </button>
                ) : (
                  <button onClick={() => setConfirmTarget(r)} className="cms-push-right" style={styles.setMinButton}>
                    Set as minimum
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Full editable release record */}
      {editor && (
        <ReleaseRecordModal
          key={editor.id}
          record={editor.record}
          prefill={editor.prefill}
          releases={releases}
          onClose={() => setEditor(null)}
          onSaved={() => { setEditor(null); loadReleases() }}
          onChanged={loadReleases}
          onDelete={(rec) => { setEditor(null); setDeleteTarget(rec) }}
        />
      )}

      <ConfirmModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete this release record?"
        message={
          deleteTarget
            ? `The internal record for ${deleteTarget.platform} ${deleteTarget.release_name} will be removed. The public release entry stays.`
            : ''
        }
        confirmLabel="Delete record"
        confirmVariant="danger"
      />

      {/* Add release */}
      <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Add Release" size="sm">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <label style={styles.fieldLabel}>
            Platform
            <select
              value={form.platform}
              onChange={e => setForm(f => ({ ...f, platform: e.target.value }))}
              style={styles.input}
            >
              {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>

          <label style={styles.fieldLabel}>
            Version
            <input
              type="text"
              value={form.version}
              onChange={e => setForm(f => ({ ...f, version: e.target.value }))}
              placeholder="e.g. 4.2.0"
              style={styles.input}
            />
          </label>

          <label style={styles.fieldLabel}>
            Release notes (optional)
            <textarea
              value={form.release_notes}
              onChange={e => setForm(f => ({ ...f, release_notes: e.target.value }))}
              rows={3}
              style={{ ...styles.input, resize: 'vertical' }}
            />
          </label>

          <label style={styles.fieldLabel}>
            Status
            <select
              value={form.status}
              onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
              style={styles.input}
            >
              {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
            <button onClick={() => setShowCreateModal(false)} style={styles.cancelButton}>
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={saving || !form.version.trim()}
              style={{ ...styles.saveButton, opacity: (saving || !form.version.trim()) ? 0.6 : 1 }}
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Confirm before flagging a version as the required minimum */}
      <ConfirmModal
        isOpen={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleConfirmMinimum}
        title="Set minimum supported version?"
        message={
          confirmTarget
            ? `Anyone on ${confirmTarget.platform} below version ${confirmTarget.version} will be blocked with a force-update screen until they update. This takes effect immediately.`
            : ''
        }
        confirmLabel="Set as minimum"
        confirmVariant="danger"
      />

      {/* Confirm before clearing a minimum-supported flag */}
      <ConfirmModal
        isOpen={!!unsetTarget}
        onClose={() => setUnsetTarget(null)}
        onConfirm={handleConfirmUnset}
        title="Unset minimum supported version?"
        message={
          unsetTarget
            ? `Force Update will turn off for ${unsetTarget.platform} — no version will be required until you set a new minimum. This takes effect immediately.`
            : ''
        }
        confirmLabel="Unset minimum"
        confirmVariant="danger"
      />

      {/* Optional: customize what people see, right after flagging a minimum version */}
      <Modal
        isOpen={!!messageStep}
        onClose={skipMessageStep}
        title="Customize what people see? (optional)"
        size="sm"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div style={{ fontSize: 13, color: 'var(--color-text-secondary)', fontFamily: 'var(--font-body)' }}>
            {messageStep
              ? `Skip this and anyone below ${messageStep.version} on ${messageStep.platform} still sees the standard update screen. Fill it in to customize the title and message they'll see.`
              : ''}
          </div>

          <label style={styles.fieldLabel}>
            Title
            <input
              type="text"
              value={messageForm.title}
              onChange={e => setMessageForm(f => ({ ...f, title: e.target.value }))}
              placeholder={DEFAULT_FORCE_UPDATE_TITLE}
              style={styles.input}
            />
          </label>

          <label style={styles.fieldLabel}>
            Message
            <textarea
              value={messageForm.message}
              onChange={e => setMessageForm(f => ({ ...f, message: e.target.value }))}
              rows={3}
              placeholder={DEFAULT_FORCE_UPDATE_MESSAGE}
              style={{ ...styles.input, resize: 'vertical' }}
            />
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
            <button onClick={skipMessageStep} style={styles.cancelButton}>
              Skip
            </button>
            <button
              onClick={saveMessageStep}
              disabled={messageSaving}
              style={{ ...styles.saveButton, opacity: messageSaving ? 0.6 : 1 }}
            >
              {messageSaving ? 'Saving…' : 'Save message'}
            </button>
          </div>
        </div>
      </Modal>
    </AdminPageHeader>
  )
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = {
  banner: {
    display: 'flex',
    flexDirection: 'column',
    gap: 'var(--space-2)',
    padding: 'var(--space-4)',
    marginBottom: 'var(--space-4)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border)',
    backgroundColor: 'var(--color-surface)',
  },
  bannerCells: { display: 'flex', gap: 'var(--space-6)', flexWrap: 'wrap' },
  bannerCell: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 140 },
  bannerLabel: {
    fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.4,
    color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-body)',
  },
  bannerValue: { fontSize: 20, fontWeight: 700, color: 'var(--color-text-primary)', fontFamily: 'var(--font-body)' },
  bannerSub: { fontSize: 12, color: 'var(--color-text-secondary)', fontFamily: 'var(--font-body)' },
  bannerBuild: { fontSize: 12, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-mono)' },
  sectionHeader: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    gap: 'var(--space-3)', marginBottom: 'var(--space-3)',
  },
  sectionTitle: { margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--color-text-primary)', fontFamily: 'var(--font-body)' },
  smallButton: {
    display: 'flex', alignItems: 'center', gap: 6, padding: 'var(--space-2) var(--space-3)',
    borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)', backgroundColor: 'transparent',
    color: 'var(--color-text-secondary)', fontSize: 13, fontWeight: 500, fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
  notice: {
    padding: 'var(--space-3)', marginBottom: 'var(--space-3)', borderRadius: 'var(--radius-sm)',
    backgroundColor: 'rgba(234,179,8,0.12)', color: '#a16207', fontSize: 13, fontFamily: 'var(--font-body)',
  },
  rowTitle: { fontWeight: 700, fontSize: 14, fontFamily: 'var(--font-body)', color: 'var(--color-text-primary)' },
  rowSummary: { fontSize: 13, color: 'var(--color-text-secondary)', fontFamily: 'var(--font-body)' },
  dateText: { fontSize: 12, color: 'var(--color-text-tertiary)', fontFamily: 'var(--font-mono)' },
  stateBadge: (state) => {
    const colors = {
      proven:   { bg: 'rgba(34,197,94,0.12)',  fg: '#16a34a' },
      problem:  { bg: 'rgba(239,68,68,0.12)',  fg: '#dc2626' },
      watching: { bg: 'rgba(59,130,246,0.12)', fg: '#2563eb' },
      pending:  { bg: 'rgba(234,179,8,0.12)',  fg: '#a16207' },
      none:     { bg: 'transparent',           fg: 'var(--color-text-tertiary)' },
    }
    const c = colors[state] ?? colors.none
    return {
      fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
      backgroundColor: c.bg, color: c.fg, fontFamily: 'var(--font-body)',
      border: state === 'none' ? '1px dashed var(--color-border)' : 'none',
    }
  },
  forceSection: {
    padding: 'var(--space-4)', borderRadius: 'var(--radius-sm)',
    border: '1px solid rgba(239,68,68,0.4)', backgroundColor: 'rgba(239,68,68,0.04)',
  },
  forceHeader: { display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-2)' },
  forceNote: {
    fontSize: 13, color: 'var(--color-text-secondary)', fontFamily: 'var(--font-body)', marginBottom: 'var(--space-3)',
  },
  addButton: {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-2)',
    padding: 'var(--space-2) var(--space-4)',
    borderRadius: 'var(--radius-sm)',
    border: 'none',
    backgroundColor: 'var(--color-accent-solid)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    fontFamily: 'var(--font-body)',
    cursor: 'pointer',
  },
  tab: (active) => ({
    padding: 'var(--space-2) var(--space-4)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border)',
    backgroundColor: active ? 'var(--color-accent-light)' : 'transparent',
    color: active ? 'var(--color-accent)' : 'var(--color-text-secondary)',
    fontSize: 13,
    fontWeight: active ? 600 : 500,
    fontFamily: 'var(--font-body)',
    cursor: 'pointer',
    textTransform: 'capitalize',
  }),
  emptyState: {
    padding: 'var(--space-6)',
    textAlign: 'center',
    color: 'var(--color-text-tertiary)',
    fontSize: 14,
    fontFamily: 'var(--font-body)',
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 'var(--space-3)',
    padding: 'var(--space-3) var(--space-4)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border)',
    backgroundColor: 'var(--color-surface)',
  },
  platformBadge: {
    fontSize: 11,
    fontWeight: 600,
    textTransform: 'uppercase',
    padding: '2px 8px',
    borderRadius: 999,
    backgroundColor: 'var(--color-bg)',
    color: 'var(--color-text-tertiary)',
    fontFamily: 'var(--font-mono)',
  },
  statusBadge: (status) => {
    const colors = {
      live:       { bg: 'rgba(34,197,94,0.12)',  fg: '#16a34a' },
      deprecated: { bg: 'rgba(234,179,8,0.12)',  fg: '#a16207' },
      blocked:    { bg: 'rgba(239,68,68,0.12)',  fg: '#dc2626' },
    }
    const c = colors[status] ?? colors.live
    return {
      fontSize: 11,
      fontWeight: 600,
      textTransform: 'capitalize',
      padding: '2px 8px',
      borderRadius: 999,
      backgroundColor: c.bg,
      color: c.fg,
      fontFamily: 'var(--font-body)',
    }
  },
  minBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 999,
    backgroundColor: 'rgba(239,68,68,0.12)',
    color: '#dc2626',
    fontFamily: 'var(--font-body)',
  },
  setMinButton: {
    padding: 'var(--space-2) var(--space-3)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border)',
    backgroundColor: 'transparent',
    color: 'var(--color-text-secondary)',
    fontSize: 13,
    fontWeight: 500,
    fontFamily: 'var(--font-body)',
    cursor: 'pointer',
    flexShrink: 0,
  },
  unsetMinButton: {
    padding: 'var(--space-2) var(--space-3)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid rgba(239,68,68,0.4)',
    backgroundColor: 'transparent',
    color: '#dc2626',
    fontSize: 13,
    fontWeight: 500,
    fontFamily: 'var(--font-body)',
    cursor: 'pointer',
    flexShrink: 0,
  },
  fieldLabel: {
    display: 'flex',
    flexDirection: 'column',
    gap: 'var(--space-2)',
    fontSize: 13,
    fontWeight: 600,
    color: 'var(--color-text-secondary)',
    fontFamily: 'var(--font-body)',
  },
  input: {
    padding: 'var(--space-2) var(--space-3)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border)',
    fontSize: 14,
    fontFamily: 'var(--font-body)',
    color: 'var(--color-text-primary)',
    backgroundColor: 'var(--color-bg)',
  },
  cancelButton: {
    padding: 'var(--space-2) var(--space-4)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--color-border)',
    backgroundColor: 'transparent',
    color: 'var(--color-text-secondary)',
    fontSize: 14,
    fontWeight: 500,
    fontFamily: 'var(--font-body)',
    cursor: 'pointer',
  },
  saveButton: {
    padding: 'var(--space-2) var(--space-4)',
    borderRadius: 'var(--radius-sm)',
    border: 'none',
    backgroundColor: 'var(--color-accent-solid)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    fontFamily: 'var(--font-body)',
    cursor: 'pointer',
  },
}