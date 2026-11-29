// A choice that survives closing the app (list or grid, sort order). 2026-11-29 (practice batch,
// My roshettas page polish). The reading and saving rules are in utils/storedChoice.js.

import { useState } from 'react'
import { readStoredChoice, saveStoredChoice } from '../utils/storedChoice'

export default function useStoredChoice(key, valid, fallback) {
  const [value, setValue] = useState(() => readStoredChoice(globalThis.localStorage, key, valid, fallback))
  const set = next => {
    if (saveStoredChoice(globalThis.localStorage, key, next, valid)) setValue(next)
  }
  return [value, set]
}
