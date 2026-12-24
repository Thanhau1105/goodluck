import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/';
export const GAMES = {
  lotto: { label: 'Lotto 5/35', route: '535', count: 5, max: 35, specialMax: 12, maxAgeDays: 3 },
  mega: { label: 'Mega 6/45', route: '645', count: 6, max: 45, specialMax: null, maxAgeDays: 8 },
  power: { label: 'Power 6/55', route: '655', count: 6, max: 55, specialMax: 55, maxAgeDays: 8 },
};
export const SECONDARY_URLS = {
  lotto: 'https://www.xsmn.net/kqxslotto535',
  mega: 'https://www.xsmn.net/kqxsmega',
  power: 'https://www.xsmn.net/kqxspower',
};

const text = (html) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ').trim();

function isoDate(value) {
  const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) throw new Error('Missing draw date');
  const [, day, month, year] = match;
  const result = `${year}-${month}-${day}`;
  const date = new Date(`${result}T00:00:00Z`);
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== result) {
    throw new Error('Invalid draw date');
  }
  return result;
}

function ballNumbers(html) {
  return [...html.matchAll(/<span\b[^>]*class=["']([^"']*)["'][^>]*>([\s\S]*?)<\/span>/gi)]
    .filter((match) => match[1].split(/\s+/).includes('bong_tron'))
    .map((match) => {
      const value = text(match[2]);
      if (!/^\d{1,2}$/.test(value)) throw new Error('Incomplete result balls');
      return Number(value);
    });
}

function makeDraw(key, id, date, numbers) {
  const game = GAMES[key];
  const count = game.count + (game.specialMax ? 1 : 0);
  if (!/^\d{5,6}$/.test(id) || Number(id) < 1 || numbers.length !== count) {
    throw new Error(`Incomplete ${game.label} result`);
  }
  const main = numbers.slice(0, game.count);
  if (main.some((n) => !Number.isInteger(n) || n < 1 || n > game.max)
      || new Set(main).size !== game.count || main.some((n, i) => i && n <= main[i - 1])) {
    throw new Error(`Invalid ${game.label} main balls`);
  }
  const special = game.specialMax ? numbers.at(-1) : null;
  if (game.specialMax && (!Number.isInteger(special) || special < 1 || special > game.specialMax)) {
    throw new Error(`Invalid ${game.label} special ball`);
  }
  // Lotto uses independent pools; the special ball can equal a main ball.
  // Power's additional ball comes from the remaining main pool.
  if (key === 'power' && main.includes(special)) throw new Error('Power bonus duplicates main ball');
  return { id, date: isoDate(date), main, special,
    sourceUrl: `${BASE}${game.route}?id=${id}&nocatche=1` };
}

export function validateDraws(draws, key, now = new Date()) {
  if (draws.length !== 3 || new Set(draws.map((d) => d.id)).size !== 3) {
    throw new Error('Expected three different completed draws');
  }
  for (let i = 0; i < draws.length; i++) {
    if (i && (Number(draws[i - 1].id) - Number(draws[i].id) !== 1 || draws[i].date > draws[i - 1].date)) {
      throw new Error('Draw history has missing or out-of-order draws');
    }
    const endOfDrawDay = new Date(`${draws[i].date}T23:59:59+07:00`);
    if (new Date(`${draws[i].date}T00:00:00+07:00`) > now) throw new Error('Future draw date');
    if (i === 0 && now - endOfDrawDay > GAMES[key].maxAgeDays * 86400000) {
      throw new Error('Upstream results are too old to treat as current');
    }
  }
  return draws;
}

export function parseHistory(html, key, now = new Date()) {
  const route = GAMES[key].route;
  const draws = [];
  for (const match of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const row = match[1];
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => m[1]);
    if (cells.length < 3) continue;
    const link = cells[1].match(new RegExp(`href=["'][^"']*/${route}\\?id=(\\d+)(?:&amp;|&|["'])`, 'i'));
    if (!link) continue;
    draws.push(makeDraw(key, link[1], text(cells[0]), ballNumbers(cells[2])));
  }
  // Sorting also handles an upstream table rendered in ascending order.
  draws.sort((a, b) => Number(b.id) - Number(a.id));
  return validateDraws(draws.slice(0, 3), key, now);
}

export function parseDetail(html, key) {
  const heading = html.match(/Kỳ quay thưởng\s*<b>\s*#(\d+)\s*<\/b>\s*ngày\s*<b>\s*(\d{2}\/\d{2}\/\d{4})\s*<\/b>/i);
  const balls = html.match(/<div\b[^>]*class=["']day_so_ket_qua_v2["'][^>]*>([\s\S]*?)<\/div>/i);
  if (!heading || !balls) throw new Error('Official detail page format changed');
  const draw = makeDraw(key, heading[1], heading[2], ballNumbers(balls[1]));
  const priorIds = [...html.matchAll(/ClientDrawResult\(['"](\d+)['"]\)/g)]
    .map((m) => m[1]).filter((id) => Number(id) < Number(draw.id));
  const previousId = priorIds.sort((a, b) => Number(b) - Number(a))[0];
  return { draw, previousId };
}

export function parseSecondary(html, key, now = new Date()) {
  const draws = [];
  const sourceUrl = SECONDARY_URLS[key];
  for (const article of html.matchAll(/<article\b[^>]*class=["']([^"']*)["'][^>]*>([\s\S]*?)<\/article>/gi)) {
    if (!article[1].split(/\s+/).includes(`vkt-${key}`)) continue;
    const header = article[2].match(/<header\b[^>]*>([\s\S]*?)<\/header>/i)?.[1] ?? '';
    const title = text(header.replace(/<[^>]*>/g, ' '));
    if (!title.includes(`Vé ${GAMES[key].label}`)) continue;
    const id = title.match(/kỳ\s+(\d+)\b/i)?.[1];
    const date = title.match(/Quay lúc\s+(\d{1,2})\s+giờ,\s+(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})/i);
    const list = article[2].match(/<ol\b[^>]*class=["']vk-o["'][^>]*>([\s\S]*?)<\/ol>/i)?.[1];
    // Live / pending articles have no completed ID or ball list; do not treat them as draws.
    if (!id || !date || !list) continue;
    const numbers = [...list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map((m) => text(m[1]))
      .filter((value) => value !== '+').map((value) => {
        if (!/^\d{1,2}$/.test(value)) throw new Error('Incomplete publisher result balls');
        return Number(value);
      });
    const [, hour, day, month, year] = date;
    if (!['13', '18', '21'].includes(hour)) throw new Error('Unexpected publisher draw time');
    const draw = makeDraw(key, id.padStart(5, '0'), `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`, numbers);
    const href = header.match(/<h2\b[^>]*>\s*<a\b[^>]*href=["']([^"']+)["']/i)?.[1];
    const link = href ? new URL(href, sourceUrl) : new URL(sourceUrl);
    const expectedPath = `${new URL(sourceUrl).pathname}/ngay-${day.padStart(2, '0')}-${month.padStart(2, '0')}-${year}`;
    if (link.origin !== new URL(sourceUrl).origin || link.pathname !== expectedPath) {
      throw new Error('Publisher draw link does not match result date');
    }
    draws.push({ ...draw, drawTime: `${hour.padStart(2, '0')}:00`, sourceUrl: link.href });
  }
  draws.sort((a, b) => Number(b.id) - Number(a.id));
  return validateDraws(draws.slice(0, 3), key, now);
}

export async function fetchHtml(url) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(20000),
        headers: { 'User-Agent': 'Goodluck-results/1.0 (+https://github.com/Thanhau1105/goodluck)', Accept: 'text/html' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const html = await response.text();
      if (html.length > 2000000) throw new Error('Unexpected source response size');
      return html;
    } catch (error) { lastError = error; }
  }
  throw lastError;
}

async function getOfficialLatest(key, fetchPage, now) {
  const game = GAMES[key];
  const sourceUrl = `${BASE}winning-number-${game.route}`;
  try {
    return { draws: parseHistory(await fetchPage(sourceUrl), key, now), source: 'Vietlott', sourceUrl };
  } catch (historyError) {
    console.warn(`${game.label}: history unavailable (${historyError.message}); trying official detail pages`);
    const draws = [];
    let url = `${BASE}${game.route}`;
    for (let i = 0; i < 3; i++) {
      const { draw, previousId } = parseDetail(await fetchPage(url), key);
      draws.push(draw);
      if (i < 2 && !previousId) throw new Error('Missing previous-draw link');
      url = `${BASE}${game.route}?id=${previousId}&nocatche=1`;
    }
    return { draws: validateDraws(draws, key, now), source: 'Vietlott', sourceUrl };
  }
}

async function getLatest(key, fetchPage, now, savedDraws = []) {
  const ensureConsistency = (result) => {
    if (savedDraws[0] && Number(result.draws[0].id) < Number(savedDraws[0].id)) {
      throw new Error('Source regressed to an older draw; keeping saved results');
    }
    for (const draw of result.draws) {
      const saved = savedDraws.find((item) => Number(item.id) === Number(draw.id));
      if (saved && (saved.date !== draw.date || saved.special !== draw.special
          || JSON.stringify(saved.main) !== JSON.stringify(draw.main))) {
        throw new Error(`Source conflicts with saved draw #${draw.id}; keeping saved results`);
      }
    }
    return result;
  };
  try {
    return ensureConsistency(await getOfficialLatest(key, fetchPage, now));
  } catch (officialError) {
    console.warn(`${GAMES[key].label}: official source unavailable (${officialError.message}); trying XSMN.net`);
    try {
      const sourceUrl = SECONDARY_URLS[key];
      return ensureConsistency({ draws: parseSecondary(await fetchPage(sourceUrl), key, now), source: 'XSMN.net', sourceUrl });
    } catch (secondaryError) {
      throw new Error(`Vietlott: ${officialError.message}; XSMN.net: ${secondaryError.message}`);
    }
  }
}

export async function updateResults(previous = {}, { fetchPage = fetchHtml, now = new Date() } = {}) {
  const timestamp = now.toISOString();
  const games = { ...previous.games };
  const updateErrors = {};
  let successes = 0;
  await Promise.all(Object.keys(GAMES).map(async (key) => {
    try {
      const { draws, source, sourceUrl } = await getLatest(key, fetchPage, now, games[key]?.draws);
      games[key] = { label: GAMES[key].label, source, sourceUrl, fetchedAt: timestamp, draws };
      successes++;
    } catch (error) {
      // Do not change fetchedAt or replace a good snapshot on a failed request.
      updateErrors[key] = error.message;
    }
  }));
  return { schemaVersion: 1, updatedAt: successes ? timestamp : previous.updatedAt ?? null,
    lastAttemptAt: timestamp, updateErrors, games };
}

async function main() {
  const target = resolve(dirname(fileURLToPath(import.meta.url)), '../data/results.json');
  let previous = {};
  try { previous = JSON.parse(await readFile(target, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const result = await updateResults(previous);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(`${target}.tmp`, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  await rename(`${target}.tmp`, target);
  for (const [key, game] of Object.entries(result.games)) {
    console.log(`${GAMES[key].label}: #${game.draws[0].id}; checked ${game.fetchedAt}`);
  }
  if (Object.keys(result.updateErrors).length) {
    console.error('Refresh errors; previous valid snapshots retained:', result.updateErrors);
    // The workflow still publishes successful games / retained snapshots, then marks the run failed.
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
