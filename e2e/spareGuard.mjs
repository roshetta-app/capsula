// LR3.3: a signed-in journey may only talk to the SPARE database (project ref below), never to live.
// The ref is the first part of the database address. Anything else is refused before any sign-in happens.
export const SPARE_REF = 'ngtnilqgtursppslqnri'

export function spareUrlOrThrow(value) {
  const url = String(value ?? '').trim().replace(/\/$/, '')
  if (url !== `https://${SPARE_REF}.supabase.co`) {
    throw new Error('The signed-in journeys only run against the spare database. The database address is not the spare\'s.')
  }
  return url
}
