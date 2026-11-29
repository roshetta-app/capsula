// A small choice kept on the phone (for example list or grid), read and saved safely.
// 2026-11-29 (practice batch, My roshettas page polish): same behaviour as the groups' remembered
// choices, written as plain functions so the plain checks can run them.
//
//   readStoredChoice(storage, key, valid, fallback)  the saved value if it is allowed, else the default
//   saveStoredChoice(storage, key, next, valid)      true when the choice is allowed (saved if the phone lets it)

export function readStoredChoice(storage, key, valid, fallback) {
  try {
    const v = storage.getItem(key);
    return valid.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

export function saveStoredChoice(storage, key, next, valid) {
  if (!valid.includes(next)) return false;
  try {
    storage.setItem(key, next);
  } catch {
    /* kept for this visit only */
  }
  return true;
}
