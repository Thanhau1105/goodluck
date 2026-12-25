import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { drawWindow, drawTimestamp, isCurrent } from '../schedule.mjs';
import { readLive, usableHistory, SECONDARY_URLS } from '../live.mjs';
import { readHistory } from '../history.mjs';
export { SECONDARY_URLS };

const BASE = 'https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/';
export const GAMES = {
  lotto: { label: 'Lotto 5/35', route: '535', count: 5, max: 35, specialMax: 12, maxAgeDays: 3 },
  mega: { label: 'Mega 6/45', route: '645', count: 6, max: 45, specialMax: null, maxAgeDays: 8 },
  power: { label: 'Power 6/55', route: '655', count: 6, max: 55, specialMax: 55, maxAgeDays: 8 },
};
export const RESULT_GRACE_MINUTES = { lotto: 15, mega: 33, power: 33 };

function missingResultError(key, target, draws) {
  const known = draws?.[0];
  return `Missing scheduled ${GAMES[key].label} result for ${new Date(target).toISOString()} after ${RESULT_GRACE_MINUTES[key]} minute grace; latest confirmed draw ${known ? `#${known.id} (${known.date})` : 'unavailable'}`;
}

function overdueResultError(key, draws, now) {
  const { latest } = drawWindow(key, Number(now));
  const actual = drawTimestamp(key, draws);
  if (actual === latest) return null;
  // While the latest draw is still within its publishing allowance, the
  // previous session must already be present. An older outage must not be
  // hidden by the start of a new grace period.
  const required = Number(now) < latest + RESULT_GRACE_MINUTES[key] * 60_000
    ? drawWindow(key, latest - 1).latest : latest;
  if (actual === required) return null;
  return missingResultError(key, required, draws);
}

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
    if (drawTimestamp(key, draws, i) > now) throw new Error('Future draw session');
    if (i && drawTimestamp(key, draws, i) >= drawTimestamp(key, draws, i - 1)) throw new Error('Overlapping draw sessions');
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
    if (key === 'lotto' ? !['13', '21'].includes(hour) : hour !== '18') throw new Error('Unexpected publisher draw time');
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
        signal: AbortSignal.timeout(8000),
        headers: { 'User-Agent': 'Goodluck-results/1.0 (+https://github.com/Thanhau1105/goodluck)', Accept: 'text/html' },
      });
      if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
      const html = await response.text();
      if (html.length > 2000000) throw new Error('Unexpected source response size');
      return html;
    } catch (error) {
      if ([403, 429].includes(error.status)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

async function getOfficialLatest(key, fetchPage, now) {
  const game = GAMES[key];
  const sourceUrl = `${BASE}winning-number-${game.route}`;
  try {
    return { draws: parseHistory(await fetchPage(sourceUrl), key, now), source: 'Vietlott', sourceUrl };
  } catch (historyError) {
    if ([403, 429].includes(historyError.status)) throw historyError;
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

async function getLatest(key, fetchPage, fetchHistory, now, savedDraws = []) {
  const candidates = [];
  const failures = [];
  const ensureConsistency = (result) => {
    if (!usableHistory(key, result?.draws, Number(now))) throw new Error('Expected three valid, consecutive completed draws');
    validateDraws(result.draws, key, now);
    if (savedDraws[0] && Number(result.draws[0].id) < Number(savedDraws[0].id)) {
      throw new Error('Source regressed to an older draw; keeping saved results');
    }
    for (const draw of result.draws) {
      const saved = savedDraws.find((item) => Number(item.id) === Number(draw.id));
      if (saved && (saved.date !== draw.date || saved.special !== draw.special
          || JSON.stringify(saved.main) !== JSON.stringify(draw.main))) {
        throw new Error(`Source conflicts with saved draw #${draw.id}; keeping saved results`);
      }
      for (const candidate of candidates) {
        const known = candidate.draws.find(item => Number(item.id) === Number(draw.id));
        if (known && (known.date !== draw.date || known.special !== draw.special
            || JSON.stringify(known.main) !== JSON.stringify(draw.main))) {
          throw new Error(`Source conflicts with verified draw #${draw.id}; keeping verified results`);
        }
      }
    }
    candidates.push(result);
    return result;
  };
  try {
    const official = ensureConsistency(await getOfficialLatest(key, fetchPage, now));
    if (isCurrent(key, official.draws, now)) return official;
  } catch (error) { failures.push(`Vietlott: ${error.message}`); }
  try {
    const sourceUrl = SECONDARY_URLS[key];
    const other = ensureConsistency({ draws: parseSecondary(await fetchPage(sourceUrl), key, now), source: 'XSMN.net', sourceUrl });
    if (isCurrent(key, other.draws, now)) return other;
  } catch (error) { failures.push(`XSMN.net: ${error.message}`); }
  try {
    const history = ensureConsistency(await fetchHistory(key, AbortSignal.timeout(12_000)));
    if (isCurrent(key, history.draws, now)) return history;
  } catch (error) { failures.push(`vietvudanh/vietlott-data: ${error.message}`); }
  if (candidates.length) {
    // A parsed HTTP200 can still be several sessions behind. Keep useful
    // progress, but let the caller report that the expected draw is missing.
    return candidates.sort((a, b) => drawTimestamp(key, b.draws) - drawTimestamp(key, a.draws)
      || Number(b.draws[0].id) - Number(a.draws[0].id))[0];
  }
  throw new Error(failures.join('; '));
}

export async function updateResults(previous = {}, { fetchPage = fetchHtml, fetchHistory = readHistory, now = new Date(), keys = Object.keys(GAMES), clock = () => now } = {}) {
  const timestamp = now.toISOString();
  const games = { ...previous.games };
  const updateErrors = { ...previous.updateErrors };
  let successes = 0;
  await Promise.all(keys.map(async (key) => {
    delete updateErrors[key];
    try {
      const { draws, source, sourceUrl } = await getLatest(key, fetchPage, fetchHistory, now, games[key]?.draws);
      const fetchedAt = clock().toISOString();
      const prior = games[key]?.draws || [];
      for (const draw of draws) {
        const known = prior.find(item => item.id === draw.id);
        if (known?.firstSeenAt) draw.firstSeenAt = known.firstSeenAt;
        else if (prior.length && Number(draw.id) > Number(prior[0].id)) draw.firstSeenAt = fetchedAt;
      }
      games[key] = { label: GAMES[key].label, source, sourceUrl, fetchedAt, draws };
      successes++;
      const overdue = overdueResultError(key, draws, Date.parse(fetchedAt));
      if (overdue) updateErrors[key] = overdue;
    } catch (error) {
      // Do not change fetchedAt or replace a good snapshot on a failed request.
      updateErrors[key] = error.message;
    }
  }));
  return { schemaVersion: 1, updatedAt: successes ? timestamp : previous.updatedAt ?? null,
    lastAttemptAt: timestamp, updateErrors, games };
}

// Pre-warmed jobs start at :56. Recompute the due games using the runner's
// actual clock so a delayed trigger (even across midnight) can catch up.
export async function scheduledResults(previous, {
  clock = () => new Date(), wait = sleep, refresh = updateResults, live = readLive,
} = {}) {
  const minute = 60_000;
  const start = clock().getTime();
  const pending = new Map();
  for (const key of Object.keys(GAMES)) {
    const { latest, next } = drawWindow(key, start);
    const target = next - start <= 4 * minute ? next : latest;
    if (drawTimestamp(key, previous.games?.[key]?.draws) !== target || previous.updateErrors?.[key]) {
      pending.set(key, target);
    }
  }
  let result = previous;
  const lastHistory = new Map();
  while (pending.size) {
    const now = clock();
    const due = [...pending.keys()].filter(key => now >= pending.get(key));
    const history = [];
    for (const key of due) {
      const current = result.games?.[key];
      if (current && !isCurrent(key, current.draws, now)) {
        // A live response may be empty, in progress, or disabled for a game.
        const entry = await live(key, current, AbortSignal.timeout(6000)).catch(() => null);
        if (entry) {
          result = { ...result, updatedAt: entry.fetchedAt, lastAttemptAt: entry.fetchedAt,
            games: { ...result.games, [key]: entry }, updateErrors: { ...result.updateErrors } };
          delete result.updateErrors[key];
          pending.delete(key);
          continue;
        }
      }
      // Recheck both full history sources at a lower frequency than the live feed.
      if (!lastHistory.has(key) || now - lastHistory.get(key) >= 5 * minute) {
        history.push(key);
        lastHistory.set(key, now);
      }
    }
    if (history.length) result = await refresh(result, { keys: history, now: clock(), clock });
    for (const [key, target] of pending) {
      const deadline = target + RESULT_GRACE_MINUTES[key] * minute;
      if (drawTimestamp(key, result.games?.[key]?.draws) === target) pending.delete(key);
      else if (clock() >= deadline) {
        // A recovery run can start after the grace period. A valid old table
        // must not turn that missed result into a successful green workflow.
        result = { ...result, lastAttemptAt: clock().toISOString(), updateErrors: {
          ...result.updateErrors,
          [key]: result.updateErrors?.[key] || missingResultError(key, target, result.games?.[key]?.draws),
        } };
        pending.delete(key);
      }
    }
    if (pending.size) await wait(minute);
  }
  return result;
}

async function main() {
  const target = resolve(dirname(fileURLToPath(import.meta.url)), '../data/results.json');
  let previous = {};
  try { previous = JSON.parse(await readFile(target, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const scheduled = process.env.SCHEDULED === 'true';
  const game = process.env.GAME || 'all';
  if (game !== 'all' && !Object.hasOwn(GAMES, game)) throw new Error('Unknown game');
  const keys = game === 'all' ? Object.keys(GAMES) : [game];
  const result = scheduled ? await scheduledResults(previous)
    : await updateResults(previous, { keys, clock: () => new Date() });
  if (result === previous) {
    console.log('All scheduled results are already current.');
    return;
  }
  await mkdir(dirname(target), { recursive: true });
  await writeFile(`${target}.tmp`, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  await rename(`${target}.tmp`, target);
  for (const [key, game] of Object.entries(result.games)) {
    const ready = isCurrent(key, game.draws);
    console.log(`${GAMES[key].label}: #${game.draws[0].id}; checked ${game.fetchedAt}; ${ready ? 'current' : 'waiting for next result'}`);
  }
  if (keys.some(key => result.updateErrors[key])) {
    console.error('Refresh errors; previous valid snapshots retained:', result.updateErrors);
    // The workflow still publishes successful games / retained snapshots, then marks the run failed.
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
