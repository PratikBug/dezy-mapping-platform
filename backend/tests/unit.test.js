import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../src/services/confidence.js';
import { validate } from '../src/modules/observations/validate.js';
import { parseBbox } from '../src/services/geo.js';

const r = (vehicleId, action, minute, confidence = 0.9) =>
  ({ vehicleId, action, confidence, capturedAt: new Date(2026, 0, 1, 0, minute) });

test('one vehicle is never enough, however often it reports', () => {
  assert.equal(evaluate([r('a', 'present', 1, 1), r('a', 'present', 2, 1)]).trusted, false);
});
test('two independent vehicles establish trust', () => {
  assert.equal(evaluate([r('a', 'present', 1), r('b', 'present', 2)]).trusted, true);
});
test('low-confidence reports stay untrusted', () => {
  assert.equal(evaluate([r('a', 'present', 1, 0.3), r('b', 'present', 2, 0.3)]).trusted, false);
});
test('one repair report does not remove a feature; two do', () => {
  const seen = [r('a', 'present', 1), r('b', 'present', 2)];
  assert.equal(evaluate([...seen, r('c', 'absent', 3)]).gone, false);
  assert.equal(evaluate([...seen, r('c', 'absent', 3), r('d', 'absent', 4)]).gone, true);
});
test('delayed absent reports older than the latest sighting are ignored', () => {
  const v = evaluate([r('c', 'absent', 1), r('d', 'absent', 2), r('a', 'present', 3), r('b', 'present', 4)]);
  assert.equal(v.gone, false);
  assert.equal(v.trusted, true);
});
test('validation', () => {
  const ok = { observation_id: 'o1', type: 'pothole', confidence: 0.9,
    location: { latitude: 12.9, longitude: 77.5 }, captured_at: new Date().toISOString() };
  assert.equal(validate(ok), null);
  assert.ok(validate({ ...ok, location: { latitude: 100, longitude: 0 } }));
  assert.ok(validate({ ...ok, captured_at: new Date(Date.now() + 3600_000).toISOString() }));
  assert.ok(validate({ ...ok, type: 'ufo' }));
  assert.equal(parseBbox([0, 0, 90, 90]), null);
});
