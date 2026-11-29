// Checks for storedChoice.js. Run with: node --test src/utils/storedChoice.check.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readStoredChoice, saveStoredChoice } from './storedChoice.js';

function fakeStorage(start = {}) {
  const data = { ...start };
  return { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; }, data };
}
const VALID = ['tiles', 'list'];

test('a saved valid choice is used', () => {
  assert.equal(readStoredChoice(fakeStorage({ k: 'list' }), 'k', VALID, 'tiles'), 'list');
});

test('nothing saved gives the default', () => {
  assert.equal(readStoredChoice(fakeStorage(), 'k', VALID, 'tiles'), 'tiles');
});

test('a saved value that is not allowed gives the default', () => {
  assert.equal(readStoredChoice(fakeStorage({ k: 'banana' }), 'k', VALID, 'tiles'), 'tiles');
});

test('storage that throws gives the default instead of an error', () => {
  const broken = { getItem() { throw new Error('blocked'); } };
  assert.equal(readStoredChoice(broken, 'k', VALID, 'tiles'), 'tiles');
  assert.equal(readStoredChoice(null, 'k', VALID, 'tiles'), 'tiles');
});

test('saving keeps only allowed values and never throws', () => {
  const s = fakeStorage();
  assert.equal(saveStoredChoice(s, 'k', 'list', VALID), true);
  assert.equal(s.data.k, 'list');
  assert.equal(saveStoredChoice(s, 'k', 'banana', VALID), false);
  assert.equal(s.data.k, 'list', 'a bad value does not overwrite the saved one');
  const broken = { setItem() { throw new Error('full'); } };
  assert.equal(saveStoredChoice(broken, 'k', 'list', VALID), true, 'the choice still applies for this visit');
});
