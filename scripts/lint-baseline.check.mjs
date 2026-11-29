// LR3.6: lint may not get worse. Every error is counted per file and rule and compared with scripts/lint-baseline.json.
// A file may keep or lower its count; a new error, or a new file with errors, fails this check.
// To lower the baseline after fixing errors: node scripts/lint-baseline.check.mjs --write
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const baselinePath = path.join(here, 'lint-baseline.json')

function currentCounts() {
  const run = spawnSync('npx', ['eslint', '.', '-f', 'json'], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: process.platform === 'win32' })
  assert.ok(run.stdout, `eslint produced no output: ${run.stderr}`)
  const files = JSON.parse(run.stdout)
  const counts = {}
  for (const f of files) {
    const rel = path.relative(root, f.filePath).split(path.sep).join('/')
    for (const m of f.messages) {
      if (m.severity !== 2) continue
      const key = `${rel}|${m.ruleId ?? 'parse-error'}`
      counts[key] = (counts[key] ?? 0) + 1
    }
  }
  return counts
}

if (process.argv.includes('--write')) {
  const counts = currentCounts()
  const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))
  fs.writeFileSync(baselinePath, JSON.stringify(sorted, null, 1) + '\n')
  console.log(`Baseline written: ${Object.values(sorted).reduce((a, b) => a + b, 0)} errors in ${Object.keys(sorted).length} file and rule pairs.`)
} else {
  test('lint errors are not worse than the baseline', { timeout: 180_000 }, () => {
    const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
    const now = currentCounts()
    const worse = Object.entries(now).filter(([key, n]) => n > (baseline[key] ?? 0))
      .map(([key, n]) => `${key}: ${n} now, ${baseline[key] ?? 0} allowed`)
    assert.deepEqual(worse, [], `New lint errors (fix them, do not raise the baseline):\n${worse.join('\n')}`)
  })
}
