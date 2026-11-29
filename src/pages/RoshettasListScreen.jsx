// All of a person's roshettas, with search and sort (Phase G step 8.2). Opened from "See all" on the
// My roshettas shelf on Topics. Looks only: the data, limits and sync come from the same hook as the shelf.
// 2026-11-29 (practice batch, My roshettas page polish): the page now has the same layout as My drug groups:
// the tinted header (back, big title, the count line under it, a round + for a new roshetta with the PRO tag at
// the free limit), the search pill inside that header, then the sort button on the left and the grid / list
// switch on the right. Roshettas show as the Home pad cards in two columns, or as card rows in the list view.
// The sort and the view are remembered on the phone. The Today / This week group labels are gone (each card
// shows its own day). Every state and message is as before.

import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTapGuard } from '../hooks/useTapGuard'
import { ArrowUpDown, Plus, Search, X } from 'lucide-react'
import BrowseHeader from '../components/drugs/home/BrowseHeader'
import GroupStateMessage from '../components/drugs/groups/GroupStateMessage'
import GroupViewToggle from '../components/drugs/groups/GroupViewToggle'
import { ProPill } from '../components/drugs/groups/GroupTile'
import { HomeRoshettaCard } from '../components/home/HomeRoshettaCard'
import RoshettaRow from '../components/roshettas/RoshettaRow'
import RoshettaStateCard from '../components/roshettas/RoshettaStateCard'
import RoshettaDetailsSheet from '../components/roshettas/RoshettaDetailsSheet'
import { shimmer } from '../components/drugs/home/shimmer'
import { useRoshettaSpecialties } from '../hooks/useRoshettaSpecialties'
import { useFavouritesContext } from '../context/FavouritesContext'
import { useAuth } from '../hooks/useAuth'
import { useBackLabel } from '../hooks/useBackLabel'
import { useDeepLinkParent } from '../hooks/useDeepLinkParent'
import { useIsPro } from '../hooks/useIsPro'
import useListScrollMemory from '../hooks/useListScrollMemory'
import useStoredChoice from '../hooks/useStoredChoice'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { syncStatusLine } from '../utils/groupSyncStatus'
import { findSpecialty } from '../utils/roshettaSpecialty'
import { sectionState, newTapAnswer } from '../utils/roshettaSectionState'
import { filterRoshettas, sortRoshettas, listMeta } from '../utils/roshettaShelfText'
import { ROUTES } from '../router'

const font = 'var(--font-body)'
const READ_ONLY_MESSAGE = 'Your roshettas are read only. Delete a roshetta or upgrade to edit.'
const SORT_LABELS = { recent: 'Recent first', az: 'A to Z' }
const GRID_STYLE = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }
const LIST_STYLE = { display: 'flex', flexDirection: 'column', gap: 8 }

export default function RoshettasListScreen() {
  const navigate = useNavigate()
  const { openPage } = useTapGuard()
  useDeepLinkParent()
  const backLabel = useBackLabel() || 'Home'
  const { roshettasApi } = useFavouritesContext()
  const specialties = useRoshettaSpecialties()
  const {
    roshettas = [], roshettasStatus = 'loading', roshettasLoadError = false, isGuest = false,
    reloadRoshettas, waitingRoshettaIds = [], waitingCount = 0, failedCount = 0, syncState = 'idle',
    retryFailedChanges, isReadOnly = false, canCreateRoshetta = true, roshettaCap = 3,
    showRoshettaLimit, showRoshettaReadOnly,
  } = roshettasApi ?? {}
  useListScrollMemory('list:roshettas', roshettasStatus !== 'loading')
  const { loading: authLoading, signInWithGoogle } = useAuth()
  const isPro = useIsPro()
  const { isOnline } = useOnlineStatus()
  const [query, setQuery] = useState('')
  const [sortMode, setSortMode] = useStoredChoice('capsula_roshettas_sort', ['recent', 'az'], 'recent')
  const [view, setView] = useStoredChoice('capsula_roshettas_view', ['tiles', 'list'], 'tiles')
  const [sheetOpen, setSheetOpen] = useState(false)

  const count = roshettas.length
  const state = sectionState({ authLoading, isGuest, status: roshettasStatus, count })
  const searching = query.trim() !== ''
  const found = useMemo(() => filterRoshettas(roshettas, query), [roshettas, query])
  const shown = useMemo(() => sortRoshettas(found, sortMode), [found, sortMode])
  const asList = view === 'list'
  const atFreeCap = !isPro && count >= roshettaCap
  const line = syncStatusLine({ online: isOnline, failedCount, waitingCount, syncState })

  function handleNew() {
    const answer = newTapAnswer({ isGuest, isReadOnly, canCreate: canCreateRoshetta })
    if (answer === 'signin') { signInWithGoogle?.(); return }
    if (answer === 'readonly') { showRoshettaReadOnly?.(); return }
    if (answer === 'limit') { showRoshettaLimit?.('roshettas'); return }
    setSheetOpen(true)
  }

  const newButton = state === 'list' && !isReadOnly ? (
    <button
      type="button"
      onClick={handleNew}
      aria-label="New roshetta"
      style={{
        position: 'relative', width: 44, height: 44, borderRadius: '50%',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        border: 'none', cursor: 'pointer', outline: 'none',
        backgroundColor: 'var(--color-surface)', color: 'var(--color-accent-text)',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <Plus size={22} strokeWidth={2.4} aria-hidden="true" />
      {atFreeCap ? <span style={{ position: 'absolute', top: -6, right: -6 }}><ProPill /></span> : null}
    </button>
  ) : null

  let subtitle = null
  if (state === 'list') {
    subtitle = searching ? `${found.length} found` : (
      <>
        {listMeta({ count, cap: roshettaCap })}
        {atFreeCap && (
          <>
            {' \u00b7 '}
            <button
              type="button"
              onClick={() => showRoshettaLimit?.('roshettas')}
              style={{
                background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                color: 'var(--color-accent-text)', fontFamily: font, fontSize: 14, fontWeight: 600,
              }}
            >
              Upgrade to Pro
            </button>
          </>
        )}
      </>
    )
  }

  const searchPill = state === 'list' ? (
    <div style={{ position: 'relative' }}>
      <Search
        size={16} strokeWidth={2} aria-hidden="true"
        style={{ position: 'absolute', insetInlineStart: 14, top: 14, color: 'var(--color-accent)' }}
      />
      <input
        type="text"
        value={query}
        onChange={e => setQuery(e.target.value)}
        placeholder="Search names or drugs"
        aria-label="Search your roshettas"
        maxLength={60}
        style={{
          width: '100%', height: 44, boxSizing: 'border-box', borderRadius: 9999,
          border: '1px solid var(--color-search-border)', backgroundColor: 'var(--color-surface)',
          padding: '0 40px', fontFamily: font, fontSize: 14, color: 'var(--color-text-primary)', outline: 'none',
        }}
      />
      {searching && (
        <button
          type="button"
          onClick={() => setQuery('')}
          aria-label="Clear search"
          style={{
            position: 'absolute', insetInlineEnd: 4, top: 0, width: 44, height: 44, border: 'none',
            background: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  ) : null

  const controls = state === 'list' ? (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
      <button
        type="button"
        onClick={() => setSortMode(sortMode === 'az' ? 'recent' : 'az')}
        aria-label={`Sorted ${sortMode === 'az' ? 'A to Z' : 'recent first'}. Tap to change`}
        style={{
          display: 'flex', alignItems: 'center', gap: 6, minHeight: 44, padding: 0,
          background: 'none', border: 'none', cursor: 'pointer', outline: 'none',
          fontFamily: font, fontSize: 14, fontWeight: 500,
          color: 'var(--color-text-secondary)', WebkitTapHighlightColor: 'transparent',
        }}
      >
        <ArrowUpDown size={16} aria-hidden="true" />
        {SORT_LABELS[sortMode] ?? SORT_LABELS.recent}
      </button>
      <GroupViewToggle value={view} onChange={setView} />
    </div>
  ) : null

  let body
  if (state === 'loading') {
    body = asList
      ? <div aria-hidden="true" style={LIST_STYLE}>{[0, 1, 2].map(i => <div key={i} style={shimmer({ height: 64, borderRadius: 16 })} />)}</div>
      : <div aria-hidden="true" style={GRID_STYLE}>{[0, 1, 2, 3].map(i => <div key={i} style={shimmer({ height: 132, borderRadius: 16 })} />)}</div>
  } else if (state === 'guest') {
    body = (
      <RoshettaStateCard
        title="Sign in to write roshettas"
        body="Your roshettas save to your account and work offline."
        actionLabel="Sign in"
        onAction={handleNew}
      />
    )
  } else if (state === 'error') {
    body = (
      <GroupStateMessage
        title="Couldn't load your roshettas"
        body={isOnline ? undefined : "You're offline. Check your connection and try again."}
        actionLabel="Try again"
        onAction={reloadRoshettas}
        secondary
      />
    )
  } else if (state === 'empty') {
    body = (
      <RoshettaStateCard
        title="Write your first roshetta"
        body="Build a prescription from library drugs, then share it as a link."
        actionLabel="Create roshetta"
        onAction={handleNew}
      />
    )
  } else {
    body = (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
        {isReadOnly && <GroupStateMessage variant="banner" tone="warning" title={READ_ONLY_MESSAGE} />}
        {line && (
          <GroupStateMessage
            variant="banner"
            tone={line.tone}
            title={line.title}
            actionLabel={failedCount > 0 ? 'Try again' : undefined}
            onAction={failedCount > 0 ? retryFailedChanges : undefined}
          />
        )}
        {roshettasLoadError && isOnline && (
          <GroupStateMessage variant="banner" title="Couldn't refresh your roshettas" actionLabel="Try again" onAction={reloadRoshettas} />
        )}

        {shown.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 12px', fontFamily: font }}>
            <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--color-text-primary)', marginBottom: 4 }}>No roshettas match</div>
            <div style={{ fontSize: 14, color: 'var(--color-text-secondary)', marginBottom: 8 }}>Check the spelling or try a drug name.</div>
            <button
              type="button"
              onClick={() => setQuery('')}
              style={{
                minHeight: 44, padding: '0 16px', background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--color-accent-text)', fontFamily: font, fontSize: 14, fontWeight: 600,
              }}
            >
              Clear search
            </button>
          </div>
        ) : (
          <div style={asList ? LIST_STYLE : GRID_STYLE}>
            {shown.map(r => (asList ? (
              <RoshettaRow
                key={r.id}
                asCard
                roshetta={r}
                specialty={findSpecialty(r.specialtyId, specialties)}
                waiting={waitingRoshettaIds.includes(r.id)}
                onOpen={() => openPage(ROUTES.ROSHETTA(r.id))}
              />
            ) : (
              <HomeRoshettaCard
                key={r.id}
                fill
                roshetta={r}
                specialty={findSpecialty(r.specialtyId, specialties)}
                waiting={waitingRoshettaIds.includes(r.id)}
                onOpen={() => openPage(ROUTES.ROSHETTA(r.id))}
              />
            )))}
          </div>
        )}
      </div>
    )
  }

  // Side gap and max width come from Layout; this page adds bottom space only (same as My drug groups).
  return (
    <div style={{ padding: '0 0 var(--space-4)' }}>
      <BrowseHeader backLabel={backLabel} onBack={() => navigate(-1)} title="My roshettas" subtitle={subtitle} action={newButton}>
        {searchPill}
      </BrowseHeader>
      {controls}
      {body}
      <RoshettaDetailsSheet
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        roshetta={null}
        onSaved={r => { if (r) openPage(ROUTES.ROSHETTA(r.id)) }}
      />
    </div>
  )
}
