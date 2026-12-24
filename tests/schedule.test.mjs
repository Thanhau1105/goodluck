import test from 'node:test';
import assert from 'node:assert/strict';
import { drawWindow, isCurrent, drawHour, slotLabel } from '../schedule.mjs';
import { appendLive } from '../live.mjs';
import { scheduledResults } from '../scripts/update-results.mjs';

const vn = time => Date.parse(time + '+07:00');
const line = (date, id, drawTime, special = 6) => ({
  id: String(id).padStart(5, '0'), date, drawTime, main: [1, 2, 3, 4, 5], special,
});
const yesterday = {
  lotto: { draws: [line('2026-12-24', 1088, '21:00'), line('2026-12-24', 1087, '13:00'), line('2026-12-23', 1086, '21:00')] },
  mega: { draws: ['23', '20', '18'].map((day, i) => ({ ...line('2026-12-' + day, 1605 - i, '18:00', null), main: [1, 2, 3, 4, 5, 6] })) },
  power: { draws: ['24', '22', '19'].map((day, i) => ({ ...line('2026-12-' + day, 1441 - i, '18:00', 7), main: [1, 2, 3, 4, 5, 6] })) },
};
const liveLotto = { live: 0, lv: 1089, date: '25-12-2026', time: '13', numbers: ['01', '04', '09', '10', '13', '09'] };

test('Vietnam time handles the two Lotto sessions, Monday gap and year rollover', () => {
  const noon = vn('2026-12-25T13:00:00');
  assert.equal(drawWindow('lotto', noon - 1).next, noon);
  assert.deepEqual(drawWindow('lotto', noon), { latest: noon, next: noon + 8 * 3600000 });
  assert.equal(slotLabel(drawWindow('lotto', vn('2026-12-31T22:59')).next), '13h ngày 01/01');
  const monday = vn('2026-12-28T18:01');
  assert.deepEqual(drawWindow('power', monday), { latest: vn('2026-12-26T18:00'), next: vn('2026-12-29T18:00') });
  assert.deepEqual(drawWindow('mega', monday), { latest: vn('2026-12-27T18:00'), next: vn('2026-12-30T18:00') });
});

test('Lotto dates without a time distinguish the noon and evening draws', () => {
  const atNoon = [{date: '2026-12-25'}, {date: '2026-12-24'}, {date: '2026-12-24'}];
  const evening = [{date: '2026-12-25'}, ...atNoon.slice(0, 2)];
  assert.deepEqual(atNoon.map((_, i) => drawHour('lotto', atNoon, i)), ['13:00','21:00','13:00']);
  assert.deepEqual(evening.map((_, i) => drawHour('lotto', evening, i)), ['21:00','13:00','21:00']);
  assert.ok(!isCurrent('lotto', atNoon, vn('2026-12-25T21:00')));
  assert.ok(isCurrent('lotto', evening, vn('2026-12-25T21:00')));
});

test('a completed live Lotto result requires the right session, intact history and next ID', () => {
  const now = vn('2026-12-25T13:02');
  const get = (data, previous = yesterday.lotto) => appendLive('lotto', previous, data, now);
  assert.equal(get({}), null);
  for (const bad of [{live: 1}, {lv: 1090}, {time: '21'}, {numbers: ['00']}, {date:'24-12-2026'}]) {
    assert.equal(get({...liveLotto, ...bad}), null);
  }
  assert.equal(get(liveLotto, { draws: [yesterday.lotto.draws[0], ...yesterday.lotto.draws.slice().reverse().slice(0, 2)] }), null);
  const fresh = get(liveLotto);
  assert.deepEqual(fresh.draws.map(d => d.id), ['01089','01088','01087']);
  assert.equal(fresh.draws[0].special, 9);
  assert.equal(fresh.draws[0].firstSeenAt, '2026-12-25T06:02:00.000Z');
});

test('Mega uses six balls and Power needs a separate, distinct seventh ball', () => {
  const event = { live: '0', lv: '1606', date: '25-12-2026', 1:'03', 2:'04', 3:'08', 4:'11', 5:'21', 6:'33' };
  const mega = appendLive('mega', yesterday.mega, event, vn('2026-12-25T18:21'));
  assert.equal(mega.draws[0].special, null);
  const power = extra => appendLive('power', yesterday.power, {...event, date:'26-12-2026', lv:'1442', 7:extra}, vn('2026-12-26T18:25'));
  assert.equal(power(undefined), null);
  assert.equal(power('33'), null);
  assert.equal(power('49').draws[0].special, 49);
});

test('early run waits for draw, polls until complete and then stops, skipping fresh games', async () => {
  let time = vn('2026-12-25T12:56:05');
  const probes = [];
  const options = {
    clock: () => new Date(time),
    wait: async ms => { time += ms; },
    refresh: async (saved, { keys }) => { assert.deepEqual(keys, ['lotto']); return saved; },
    live: async (key, previous) => {
      probes.push([key, time]);
      return time >= vn('2026-12-25T13:02') ? appendLive(key, previous, liveLotto, time) : null;
    },
  };
  const snapshot = await scheduledResults({ games: yesterday }, options);
  assert.equal(probes.length, 3);
  assert.equal(probes[0][1], vn('2026-12-25T13:00:05'));
  assert.equal(snapshot.games.lotto.draws[0].id, '01089');
  assert.equal(snapshot.games.mega, yesterday.mega);
  assert.equal(await scheduledResults(snapshot, options), snapshot);
  assert.equal(probes.length, 3);
});

test('a late Friday trigger checks Mega, not Power, and exits after one recovery pass', async () => {
  const next = appendLive('lotto', yesterday.lotto, liveLotto, vn('2026-12-25T13:02'));
  const saved = { games: { ...yesterday, lotto: next } };
  const keysChecked = [];
  await scheduledResults(saved, {
    clock: () => new Date(vn('2026-12-25T18:48')),
    wait: async () => assert.fail('late trigger should not wait'),
    live: async () => null,
    refresh: async (snapshot, { keys }) => { keysChecked.push(...keys); return snapshot; },
  });
  assert.deepEqual(keysChecked, ['mega']);
});
