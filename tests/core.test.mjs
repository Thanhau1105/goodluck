import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLines, exclusionsFromDraws, validDraw, GAMES } from '../core.mjs';

test('all games respect exclusions, cardinality and cross-line uniqueness', () => {
  for (const [id, game] of Object.entries(GAMES)) {
    for (let repeat = 0; repeat < 50; repeat++) {
      const lines = generateLines(id, 5, new Set([1, 2, 3]), new Set([1, 2]));
      assert.equal(lines.length, 5);
      const all = lines.flatMap(line => line.main);
      assert.equal(new Set(all).size, game.count * 5);
      for (const line of lines) {
        assert.equal(line.main.length, game.count);
        assert.deepEqual(line.main, [...line.main].sort((a, b) => a - b));
        assert.ok(line.main.every(n => n >= 4 && n <= game.max));
        if (game.specialMax) assert.ok(line.special >= 3 && line.special <= 12);
        else assert.equal(line.special, null);
      }
    }
  }
});

test('Lotto special pool is independent of the main pool', () => {
  const line = generateLines('lotto', 1, new Set(), new Set(), false, () => 0)[0];
  assert.deepEqual(line.main, [1, 2, 3, 4, 5]);
  assert.equal(line.special, 1);
});

test('insufficient pools fail before returning partial results', () => {
  assert.throws(() => generateLines('mega', 5, new Set(Array.from({ length: 20 }, (_, i) => i + 1))), /cần ít nhất 30/);
  assert.throws(() => generateLines('lotto', 1, new Set(), new Set(Array.from({ length: 12 }, (_, i) => i + 1))), /12 số phụ/);
  assert.throws(() => generateLines('bad', 1), /hợp lệ/);
  assert.throws(() => generateLines('mega', 0), /hợp lệ/);
});

test('reusing numbers across lines permits five lines from six remaining numbers', () => {
  const excluded = new Set(Array.from({ length: 39 }, (_, i) => i + 1));
  const lines = generateLines('mega', 5, excluded, new Set(), false);
  assert.equal(lines.length, 5);
  assert.ok(lines.every(line => line.main.join() === '40,41,42,43,44,45'));
});

test('three draws union main and Lotto special exclusions separately', () => {
  const draws = [
    { id: '10', date: '2026-12-24', main: [1, 2, 3, 4, 5], special: 6 },
    { id: '9', date: '2026-12-24', main: [2, 3, 4, 5, 6], special: 7 },
    { id: '8', date: '2026-12-23', main: [3, 4, 5, 6, 7], special: 8 },
  ];
  const result = exclusionsFromDraws('lotto', draws);
  assert.deepEqual([...result.main], [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual([...result.special], [6, 7, 8]);
});

test('Power bonus is never imported into playable exclusions', () => {
  const result = exclusionsFromDraws('power', [{ id: '100', date: '2026-12-24', main: [1, 2, 3, 4, 5, 6], special: 7 }]);
  assert.deepEqual([...result.main], [1, 2, 3, 4, 5, 6]);
  assert.equal(result.special.size, 0);
});

test('invalid remote draws cannot enter exclusions', () => {
  const draw = { id: '100', date: '2026-12-24', main: [1, 2, 3, 4, 5], special: 6 };
  assert.ok(validDraw('lotto', draw));
  for (const bad of [null, { ...draw, date: '2026-02-30' }, { ...draw, main: [1, 1, 2, 3, 4] }, { ...draw, special: 13 }, { ...draw, id: '<img>' }]) {
    assert.equal(validDraw('lotto', bad), false);
    assert.throws(() => exclusionsFromDraws('lotto', [bad]));
  }
});
