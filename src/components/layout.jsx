import { useLocation } from 'react-router-dom'
import BottomNav from './BottomNav'
import OfflineStatusToast from './ui/OfflineStatusToast'
import NotificationsBanner from './ui/NotificationsBanner'
import PageEntrance from './ui/PageEntrance'

/**
 * Routes that render their own top section and suppress the shared header.
 * '/favourites' added — FavouritesScreen now renders its own hero (logo +
 * heading) and sliding sticky header, same reason '/' and '/conditions'
 * are suppressed here.
 *
 * '/drugs' added (2026-08-09) — DrugsScreen renders its own DrugsHero and
 * sliding sticky header (drug_library_ui_ux, plan §7 step 1a.1), same as
 * Favourites and Conditions. Only the drug LIST route ('/drugs' exact) was
 * missing here — the drug DETAIL prefix ('/drugs/') was already suppressed
 * separately below, which is why this was easy to miss.
 *
 * '/account' added (Phase F13 Mini-stage 1) — AccountScreen renders its own
 * "Account" heading in place of the shared logo header, same as the other
 * three bottom-nav destinations above.
 *
 * '/roshettas' added (2026-11-29, practice batch) — the My roshettas list now draws its own tinted
 * header (back, title, search), like My drug groups under '/drugs/', so the logo bar goes.
 */
const HEADER_SUPPRESSED_ROUTES = ['/', '/conditions', '/favourites', '/drugs', '/account', '/roshettas']

/**
 * Route prefixes that render their own top section and suppress the shared
 * header. Condition detail screens (/conditions/:slug) render their own
 * DetailHeader (back/share/favourite + tab strip) — without this, Layout's
 * shared header rendered on top of it as a second header bar.
 *
 * 2026-07-20 (drug_library_ui_ux, plan §7 step 2a, decision 4.23): added
 * '/drugs/' — the drug detail page renders its own sticky header too, so
 * it needs the same suppression. Unlike '/conditions/', this is NOT also
 * added to SELF_CONTAINED_SCROLL_PREFIXES below — the drug detail header
 * is a plain sticky header inside the page's normal scroll, not the
 * measured-height/internal-scroll-box setup ConditionDetailScreen uses to
 * protect its tab strip, so there's nothing here for that machinery to
 * protect.
 *
 * 2026-11-14 (Roshetta plan, step 4.2a): added '/roshetta/' — the roshetta page
 * draws its own Back row, same as the drug group page under '/drugs/'.
 */
const HEADER_SUPPRESSED_PREFIXES = ['/conditions/', '/drugs/', '/roshetta/']

/**
 * Route prefixes whose screens size and scroll themselves internally.
 * ConditionDetailScreen measures its own height to exactly fill the
 * viewport and already reserves its own bottom-nav clearance inside its
 * internal scroll box. If Layout also adds its usual bottom-nav padding
 * on <main> for these routes, the real page becomes taller than the
 * viewport (permanently, not just briefly) — enough for a touch-drag to
 * scroll the whole document instead of just the screen's internal box,
 * dragging the screen's own sticky header along with it. Skip the padding
 * here so this screen's self-managed spacing is the only spacing that applies.
 */
const SELF_CONTAINED_SCROLL_PREFIXES = ['/conditions/']

/**
 * One shared side gap for every screen (16px, was 24px). Layout publishes it
 * as --page-gutter on its root element; <main>, the shared header and each
 * screen's own sliding header read it, so they always line up and the value
 * is changed in this one place.
 */
const PAGE_GUTTER = 'var(--space-4)'

export default function Layout({ children }) {
  const { pathname } = useLocation()
  const suppressHeader = HEADER_SUPPRESSED_ROUTES.includes(pathname) ||
    HEADER_SUPPRESSED_PREFIXES.some(prefix => pathname.startsWith(prefix))
  const suppressBottomPadding = SELF_CONTAINED_SCROLL_PREFIXES.some(prefix => pathname.startsWith(prefix))

  return (
    <div style={{
      // Live, JS-measured viewport height (see useVisualViewport, called
      // once in App.jsx) instead of the browser's own 100dvh estimate —
      // same fix as body in globals.css, for the same reason.
      minHeight:       'var(--viewport-height, 100dvh)',
      backgroundColor: 'var(--color-bg)',
      fontFamily:      'var(--font-body)',
      color:           'var(--color-text-primary)',
      '--page-gutter': PAGE_GUTTER,
    }}>
      <OfflineStatusToast />

      {!suppressHeader && (
        <header style={{
          position:        'sticky',
          top:             0,
          zIndex:          50,
          backgroundColor: 'var(--color-surface)',
          borderBottom:    '1px solid var(--color-border)',
          padding:         'var(--space-3) var(--page-gutter)',
          display:         'flex',
          alignItems:      'center',
        }}>
          <div style={{
            width:      '100%',
            maxWidth:   680,
            margin:     '0 auto',
            display:    'flex',
            alignItems: 'center',
          }}>
            <img
              src={`${import.meta.env.BASE_URL}logo.svg`}
              alt="Capsula"
              className="capsula-logo"
              style={{ display: 'block', height: 22, width: 'auto' }}
            />
          </div>
        </header>
      )}

      <NotificationsBanner />

      {/* --page-gutter (16px) sides. Bottom pad accounts for BottomNav only —
          keyboard resizing is handled natively via interactive-widget=resizes-content
          on the viewport meta tag, so no JS-computed height is needed here.
          Skipped on self-contained-scroll routes (see
          SELF_CONTAINED_SCROLL_PREFIXES above) — those screens already
          reserve their own bottom-nav clearance internally, and adding it
          again here would make the document taller than the viewport. */}
      <main style={{
        maxWidth: 680,
        margin:   '0 auto',
        padding:  suppressBottomPadding
          ? '0 var(--page-gutter) 0'
          : '0 var(--page-gutter) calc(var(--space-12) + 60px)',
      }}>
        <PageEntrance>{children}</PageEntrance>
      </main>

      <BottomNav />
    </div>
  )
}
