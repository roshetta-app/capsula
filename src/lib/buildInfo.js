/**
 * src/lib/buildInfo.js
 * Which build is this? (added 2026-11-29, plan item P12 and release orientation)
 *
 * The build robot passes two values when it builds the site:
 *   VITE_BUILD_ENV  'live' for the real app, 'test' for the test copy
 *   VITE_BUILD_SHA  the full commit the site was built from
 * A local build has neither, and is shown as a local build. Nothing here touches data or
 * sign-in; it only produces a short line of text for the Account page and the CMS menu.
 */

export function makeBuildInfo(rawEnv, rawSha) {
  const e = String(rawEnv ?? '').trim().toLowerCase()
  const env = e === 'live' || e === 'test' ? e : 'local'
  const sha = String(rawSha ?? '').trim().toLowerCase().replace(/[^0-9a-f]/g, '').slice(0, 7)
  let text
  if (env === 'test') text = sha ? `TEST COPY · build ${sha}` : 'TEST COPY'
  else if (env === 'live') text = sha ? `Build ${sha}` : 'Build unknown'
  else text = 'Local build'
  return { env, sha, text }
}

const meta = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {}

export const BUILD = makeBuildInfo(meta.VITE_BUILD_ENV, meta.VITE_BUILD_SHA)
