import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, SECONDARY_URLS, parseHistory, parseDetail, parseSecondary, updateResults } from './update-results.mjs';

const now = new Date('2026-12-24T15:15:00Z');
const sample = {
  lotto: [
    ['01088', '24/12/2026', [1, 4, 5, 9, 20, 9]],
    ['01087', '24/12/2026', [4, 6, 16, 22, 33, 8]],
    ['01086', '23/12/2026', [1, 13, 14, 26, 31, 5]],
  ],
  mega: [
    ['01605', '23/12/2026', [1, 22, 23, 36, 39, 41]],
    ['01604', '20/12/2026', [8, 13, 16, 33, 36, 43]],
    ['01603', '18/12/2026', [2, 10, 25, 29, 41, 44]],
  ],
  power: [
    ['01441', '24/12/2026', [4, 7, 14, 19, 21, 45, 18]],
    ['01440', '22/12/2026', [5, 18, 19, 21, 44, 45, 34]],
    ['01439', '19/12/2026', [2, 6, 9, 10, 27, 51, 14]],
  ],
};

function balls(numbers) {
  return numbers.map((n, i) => `${i === numbers.length - 1 ? '<span class="bong_tron-sperator">|</span>' : ''}<span class="bong_tron small no-margin-right">${String(n).padStart(2, '0')}</span>`).join('');
}
function history(key, entries = sample[key]) {
  return `<table><tr><th>Ngày</th><th>Kỳ</th><th>Bộ số</th></tr>${entries.map(([id, date, numbers]) =>
    `<tr><td>${date}</td><td><a href="/vi/trung-thuong/ket-qua-trung-thuong/${GAMES[key].route}?id=${id}&amp;nocatche=1">${id}</a></td><td><div class="day_so_ket_qua_v2">${balls(numbers)}</div></td></tr>`).join('')}</table>`;
}
function detail(key, entry, previousId) {
  const [id, date, numbers] = entry;
  return `<h5>Kỳ quay thưởng <b>#${id}</b> ngày <b>${date}</b></h5><div class="day_so_ket_qua_v2"><center>${balls(numbers)}</center></div><a href="javascript:ClientDrawResult('${previousId}')">Trước</a>`;
}
function secondary(key, entries = sample[key]) {
  const path = new URL(SECONDARY_URLS[key]).pathname;
  return entries.map(([id, date, numbers]) => {
    const [day, month, year] = date.split('/');
    const hour = key === 'lotto' ? (Number(id) % 2 ? '13' : '21') : '18';
    const items = numbers.map((n, i) => `${GAMES[key].specialMax && i === numbers.length - 1 ? '<li class="cong">+</li>' : ''}<li${i === numbers.length - 1 ? ' class="db"' : ''}>${String(n).padStart(2, '0')}</li>`).join('');
    return `<article class="vk vk-cuongve vkt-${key}"><header class="vk-cuong"><div><h2><a href="${path}/ngay-${day}-${month}-${year}">Vé ${GAMES[key].label} kỳ ${Number(id)}</a></h2><p>Quay lúc ${hour} giờ, ${Number(day)} tháng ${Number(month)} năm ${year}</p></div></header><ol class="vk-o">${items}</ol></article>`;
  }).join('');
}

test('parses three official-table formats; Lotto special may equal main; Power bonus stays separate', () => {
  for (const key of Object.keys(GAMES)) {
    const draws = parseHistory(history(key), key, now);
    assert.equal(draws.length, 3);
    assert.equal(draws[0].id, sample[key][0][0]);
    assert.equal(draws[0].date, key === 'mega' ? '2026-12-23' : '2026-12-24');
    assert.equal(draws[0].main.length, GAMES[key].count);
  }
  const lotto = parseHistory(history('lotto'), 'lotto', now)[0];
  assert.equal(lotto.special, 9);
  assert.ok(lotto.main.includes(lotto.special));
  const power = parseHistory(history('power'), 'power', now)[0];
  assert.equal(power.special, 18);
  assert.ok(!power.main.includes(18));
  assert.equal(parseHistory(history('mega'), 'mega', now)[0].special, null);
});

test('rejects missing, duplicate, invalid, future, stale or wrong-game data', () => {
  assert.throws(() => parseHistory('<html>Cloudflare challenge</html>', 'lotto', now));
  assert.throws(() => parseHistory(history('mega'), 'lotto', now));
  assert.throws(() => parseHistory(history('lotto', sample.lotto.slice(0, 2)), 'lotto', now));
  for (const changed of [
    ['01088', '24/12/2026', [1, 1, 5, 9, 20, 9]],
    ['01088', '24/12/2026', [1, 4, 5, 9, 36, 9]],
    ['01088', '24/12/2026', [1, 4, 5, 9, 20, 13]],
    ['01088', '31/02/2026', [1, 4, 5, 9, 20, 9]],
    ['01088', '25/12/2026', [1, 4, 5, 9, 20, 9]],
    ['01087', '24/12/2026', [1, 4, 5, 9, 20, 9]],
  ]) {
    assert.throws(() => parseHistory(history('lotto', [changed, ...sample.lotto.slice(1)]), 'lotto', now));
  }
  assert.throws(() => parseHistory(history('lotto'), 'lotto', new Date('2027-01-10T00:00:00Z')));
  assert.throws(() => parseHistory(history('power', [['01441', '24/12/2026', [4, 7, 14, 19, 21, 45, 21]], ...sample.power.slice(1)]), 'power', now));
});

test('detail parser follows explicit previous-draw links', () => {
  const result = parseDetail(detail('lotto', sample.lotto[0], '01087'), 'lotto');
  assert.equal(result.draw.id, '01088');
  assert.equal(result.previousId, '01087');
});

const fetchTables = async (url) => {
  const key = Object.keys(GAMES).find((key) => url.includes(`winning-number-${GAMES[key].route}`));
  if (!key) throw new Error('Unexpected detail request');
  return history(key);
};

test('source failures retain old arrays and checked time; partial success reports per-game errors', async () => {
  const previous = await updateResults({}, { fetchPage: fetchTables, now });
  const nextTime = new Date('2026-12-24T16:15:00Z');
  const blocked = await updateResults(previous, { fetchPage: async () => { throw new Error('HTTP 503'); }, now: nextTime });
  assert.deepEqual(blocked.games, previous.games);
  assert.equal(blocked.updatedAt, previous.updatedAt);
  assert.equal(Object.keys(blocked.updateErrors).length, 3);
  assert.equal(blocked.lastAttemptAt, nextTime.toISOString());
  const partial = await updateResults(previous, { fetchPage: async (url) => {
    if (url.includes('535')) throw new Error('Timeout');
    return fetchTables(url);
  }, now: nextTime });
  assert.equal(partial.games.lotto.fetchedAt, previous.games.lotto.fetchedAt);
  assert.equal(partial.games.mega.fetchedAt, nextTime.toISOString());
  assert.deepEqual(Object.keys(partial.updateErrors), ['lotto']);
});

test('uses three official detail pages when history format is unavailable', async () => {
  const fetchPage = async (url) => {
    if (url.includes('winning-number-')) return '<html>Format changed</html>';
    const key = Object.keys(GAMES).find((key) => url.includes(`/${GAMES[key].route}`));
    const id = new URL(url).searchParams.get('id');
    const index = id ? sample[key].findIndex((entry) => entry[0] === id) : 0;
    return detail(key, sample[key][index], sample[key][index + 1]?.[0] ?? '00001');
  };
  const result = await updateResults({}, { fetchPage, now });
  assert.deepEqual(result.updateErrors, {});
  assert.equal(result.games.lotto.draws[2].id, '01086');
});

test('refuses to overwrite a newer snapshot with a regressed source', async () => {
  const previous = await updateResults({}, { fetchPage: fetchTables, now });
  previous.games.lotto.draws[0].id = '01089';
  const result = await updateResults(previous, { fetchPage: fetchTables, now: new Date('2026-12-24T16:15:00Z') });
  assert.equal(result.games.lotto.draws[0].id, '01089');
  assert.equal(result.games.lotto.fetchedAt, previous.games.lotto.fetchedAt);
  assert.match(result.updateErrors.lotto, /regressed/);
});

test('secondary publisher parses all game results and explicit draw sessions', () => {
  for (const key of Object.keys(GAMES)) {
    const draws = parseSecondary(secondary(key), key, now);
    const official = parseHistory(history(key), key, now);
    assert.deepEqual(draws.map(({ id, date, main, special }) => ({ id, date, main, special })),
      official.map(({ id, date, main, special }) => ({ id, date, main, special })));
    assert.ok(draws[0].sourceUrl.startsWith(SECONDARY_URLS[key]));
  }
  assert.equal(parseSecondary(secondary('lotto'), 'lotto', now)[0].drawTime, '21:00');
  assert.equal(parseSecondary(secondary('lotto'), 'lotto', now)[1].drawTime, '13:00');
  assert.throws(() => parseSecondary(secondary('lotto'), 'power', now));
  assert.throws(() => parseSecondary(secondary('lotto').replace('<li>01</li>', '<li>?</li>'), 'lotto', now));
  assert.throws(() => parseSecondary(secondary('lotto').replace('/ngay-24-12-2026', '/ngay-25-12-2026'), 'lotto', now));
});

test('blocked official source falls back to named publisher without claiming official fetch', async () => {
  const previous = await updateResults({}, { fetchPage: fetchTables, now });
  const fetchPage = async (url) => {
    if (url.includes('vietlott.vn')) throw new Error('HTTP 403');
    const key = Object.keys(GAMES).find((key) => url === SECONDARY_URLS[key]);
    assert.ok(key);
    return secondary(key);
  };
  const timestamp = new Date('2026-12-24T16:15:00Z');
  const result = await updateResults(previous, { fetchPage, now: timestamp });
  assert.deepEqual(result.updateErrors, {});
  for (const key of Object.keys(GAMES)) {
    assert.equal(result.games[key].source, 'XSMN.net');
    assert.equal(result.games[key].sourceUrl, SECONDARY_URLS[key]);
    assert.equal(result.games[key].fetchedAt, timestamp.toISOString());
  }
});

test('a stale official table cannot hide a new Lotto session and its first observation survives rechecks', async () => {
  const previous = await updateResults({}, { fetchPage: fetchTables, now });
  const nextDraws = [['01089', '25/12/2026', [1, 2, 3, 4, 5, 8]], ...sample.lotto.slice(0, 2)];
  const fetchPage = url => url === SECONDARY_URLS.lotto ? secondary('lotto', nextDraws) : fetchTables(url);
  const checked = new Date('2026-12-25T06:02:00Z');
  const result = await updateResults(previous, { keys: ['lotto'], fetchPage, now: checked });
  assert.equal(result.games.lotto.draws[0].id, '01089');
  assert.equal(result.games.lotto.source, 'XSMN.net');
  assert.equal(result.games.mega.fetchedAt, previous.games.mega.fetchedAt);
  const recheck = await updateResults(result, { keys: ['lotto'], fetchPage, now: new Date('2026-12-25T06:25:00Z') });
  assert.equal(recheck.games.lotto.draws[0].firstSeenAt, checked.toISOString());
});

test('conflicting publisher numbers for known draws never overwrite a valid snapshot', async () => {
  const previous = await updateResults({}, { fetchPage: fetchTables, now });
  const fetchPage = async (url) => {
    if (url.includes('vietlott.vn')) throw new Error('HTTP 403');
    const key = Object.keys(GAMES).find((key) => url === SECONDARY_URLS[key]);
    const entries = structuredClone(sample[key]);
    entries[0][2][0] = entries[0][2][0] + 1;
    return secondary(key, entries);
  };
  const result = await updateResults(previous, { fetchPage, now: new Date('2026-12-24T16:15:00Z') });
  assert.deepEqual(result.games, previous.games);
  assert.equal(Object.keys(result.updateErrors).length, 3);
  assert.match(result.updateErrors.lotto, /conflicts with saved draw/);
});
