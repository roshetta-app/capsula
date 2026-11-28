import { createClient } from '@supabase/supabase-js'
import { Capacitor } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { chooseServer, refreshRemoteConfig, addressBookOn } from './remoteConfig'

const BUILT_IN_URL  = import.meta.env.VITE_SUPABASE_URL
const BUILT_IN_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!BUILT_IN_URL || !BUILT_IN_ANON) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env')
}

// Track S, step S10 (2026-11-26) - remote address book. The server pair is the one saved on the
// phone from an earlier read of config.json on the static host, or the built-in pair. Chosen
// right here from what is already on the phone, so the app never waits for the network.
const browserStorage = (() => { try { return window.localStorage } catch { return null } })()
// LR2.2 (2026-11-28): a preview build sets VITE_ADDRESS_BOOK=off, so it never follows the live file.
const ADDRESS_BOOK_ON = addressBookOn(import.meta.env.VITE_ADDRESS_BOOK)
const SERVER = chooseServer({ url: BUILT_IN_URL, anon: BUILT_IN_ANON }, browserStorage, ADDRESS_BOOK_ON)
const SUPABASE_URL  = SERVER.url
const SUPABASE_ANON = SERVER.anon

// Stage 3 (F6) bug fix, 2026-08-13 — confirmed on-device: Supabase's
// default auth storage is the browser's localStorage. Android can (and,
// per this session's logcat, did) kill the app's process in the
// background while the user is choosing a Google account in the system
// browser, to free memory. localStorage writes made just before that
// aren't guaranteed to have been flushed to disk yet, so the PKCE code
// verifier written right before opening the browser can be gone by the
// time the app is relaunched via the redirect — Supabase's own exchange
// call then fails with "invalid flow state, no valid flow state found",
// exactly as seen in this session's log, even though the redirect itself
// arrived correctly. This only matters for the OAuth code-verifier
// round-trip; it doesn't affect the web build, which never gets killed
// mid-flow the same way. Fix: on native only, back auth storage with
// '@capacitor/preferences', which writes to Android's SharedPreferences
// (a real, durable, synchronous-on-the-native-side store) instead of the
// WebView's localStorage. Web keeps the default (unset = localStorage).
const capacitorPreferencesStorageAdapter = {
  getItem: async (key) => {
    const { value } = await Preferences.get({ key })
    return value
  },
  setItem: async (key, value) => {
    await Preferences.set({ key, value })
  },
  removeItem: async (key) => {
    await Preferences.remove({ key })
  },
}

// flowType explicitly set to 'pkce' (Stage 3, F6) rather than left on the
// library default. PKCE is Supabase's documented recommendation for
// mobile/deep-link OAuth flows (native sign-in exchanges an auth code for
// a session, rather than parsing tokens out of a redirect URL's hash) and
// works identically for the existing web flow, so this is a safe default
// for both build targets, not just native.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    flowType: 'pkce',
    ...(Capacitor.isNativePlatform()
      ? { storage: capacitorPreferencesStorageAdapter }
      : {}),
  },
})

// After the app is up, read the address book in the background. A changed pair is only saved for
// the NEXT start.
if (ADDRESS_BOOK_ON && typeof window !== 'undefined' && browserStorage) {
  setTimeout(() => {
    refreshRemoteConfig({
      fetchFn: (u, o) => fetch(u, o),
      storage: browserStorage,
      builtIn: { url: BUILT_IN_URL, anon: BUILT_IN_ANON },
    })
  }, 3000)
}
