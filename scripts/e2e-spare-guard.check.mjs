// LR3.3: signed-in browser journeys may only talk to the spare database, never to live.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spareUrlOrThrow } from '../e2e/spareGuard.mjs'

test('accepts only the spare database address, trailing slash removed', () => {
  assert.equal(spareUrlOrThrow('https://ngtnilqgtursppslqnri.supabase.co'), 'https://ngtnilqgtursppslqnri.supabase.co')
  assert.equal(spareUrlOrThrow('https://ngtnilqgtursppslqnri.supabase.co/'), 'https://ngtnilqgtursppslqnri.supabase.co')
})

test('refuses the live database, other hosts, plain http, paths and empty values', () => {
  for (const bad of [
    'https://szzsqjpmcqsmvkvncgln.supabase.co',
    'http://ngtnilqgtursppslqnri.supabase.co',
    'https://ngtnilqgtursppslqnri.supabase.co.evil.com',
    'https://evil.com/ngtnilqgtursppslqnri.supabase.co',
    'https://ngtnilqgtursppslqnri.supabase.co/rest/v1',
    '', undefined, null,
  ]) {
    assert.throws(() => spareUrlOrThrow(bad), /spare database/, String(bad))
  }
})
