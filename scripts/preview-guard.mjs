// LR2.2: two safety checks for the test-address (preview) website.
//   node scripts/preview-guard.mjs host <branch>   -> prints the test address for a branch, or stops
//   node scripts/preview-guard.mjs dist [folder]   -> reads the BUILT site and stops if it names the live server
// Used by .github/workflows/preview-cloudflare.yml. Nothing here talks to a server and no key is read:
// the two server addresses come in as LIVE_SUPABASE_URL and PREVIEW_SUPABASE_URL (addresses, not keys).
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const PROJECT = 'capsula-app'
// Cloudflare turns a branch name into a test address. To be sure which address that is, only plain names
// are accepted: preview-, then small letters, digits and hyphens, at most 28 characters in all.
const BRANCH_RULE = /^preview-[a-z0-9]([a-z0-9-]{0,18}[a-z0-9])?$/

export function previewHostFor(branch) {
  const name = String(branch ?? '')
  if (!BRANCH_RULE.test(name)) {
    throw new Error(
      `The branch "${name}" cannot get a test address. Use a name that starts with preview-, then small letters, digits and hyphens, at most 28 characters in all (for example preview-sign-in).`
    )
  }
  return `https://${name}.${PROJECT}.pages.dev`
}

const hostOf = (url) => String(url ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0]

const SKIP_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.gz', '.br', '.zip', '.mp4', '.webm', '.pdf'])

function listFiles(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFiles(full))
    else if (!SKIP_EXT.has(path.extname(entry.name).toLowerCase())) out.push(full)
  }
  return out
}

// Returns a list of plain-language problems; empty means the build is safe to upload as a test address.
// The service worker file (sw.js, in the top folder) is the one place allowed to name the live server: it
// only reports a tap on a notification, and a test address can never receive one (the spare cannot send).
export function checkPreviewDist(distDir, { liveUrl, previewUrl }) {
  const problems = []
  const liveHost = hostOf(liveUrl)
  const spareHost = hostOf(previewUrl)
  if (!liveHost) problems.push('The live server address (LIVE_SUPABASE_URL) is not set, so the build cannot be checked.')
  if (!spareHost) problems.push('The spare server address (PREVIEW_SUPABASE_URL) is not set, so the test address would not use the spare.')
  if (liveHost && spareHost && liveHost === spareHost) problems.push('The spare server address is the same as the live one. A test address must never use the live server.')
  if (problems.length) return problems
  if (!fs.existsSync(distDir) || !fs.statSync(distDir).isDirectory()) return [`There is no built site in ${distDir} to check.`]

  const withLive = []
  let sawSpare = false
  for (const file of listFiles(distDir)) {
    const rel = path.relative(distDir, file).split(path.sep).join('/')
    const text = fs.readFileSync(file, 'utf8').toLowerCase()
    if (text.includes(spareHost)) sawSpare = true
    if (rel !== 'sw.js' && text.includes(liveHost)) withLive.push(rel)
  }
  if (withLive.length) {
    const shown = withLive.slice(0, 3).join(', ') + (withLive.length > 3 ? ` and ${withLive.length - 3} more` : '')
    problems.push(`The test build contains the LIVE server address (in ${shown}). It could touch real data, so nothing is uploaded.`)
  }
  if (!sawSpare) problems.push('The test build does not contain the spare (test database) address, so it was not built for the spare.')
  return problems
}

function main() {
  const cmd = process.argv[2]
  if (cmd === 'host') {
    console.log(previewHostFor(process.argv[3]))
  } else if (cmd === 'dist') {
    const dist = path.resolve(process.argv[3] || 'dist')
    const problems = checkPreviewDist(dist, {
      liveUrl: process.env.LIVE_SUPABASE_URL,
      previewUrl: process.env.PREVIEW_SUPABASE_URL,
    })
    if (problems.length) {
      for (const p of problems) console.error('PROBLEM: ' + p)
      process.exit(1)
    }
    console.log(`Test build checked: it uses the spare server and never names the live one (${dist})`)
  } else {
    console.error('Usage: node scripts/preview-guard.mjs host <branch> | dist [folder]')
    process.exit(2)
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main() } catch (e) { console.error(e.message); process.exit(1) }
}
