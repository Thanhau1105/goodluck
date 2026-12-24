import { GAMES, validDraw } from './core.mjs';
import { drawWindow, drawTimestamp, isCurrent } from './schedule.mjs';

const CHANNEL = { lotto: 122, mega: 115, power: 117 };
export const SECONDARY_URLS = {
  lotto: 'https://www.xsmn.net/kqxslotto535',
  mega: 'https://www.xsmn.net/kqxsmega',
  power: 'https://www.xsmn.net/kqxspower',
};

export function usableHistory(key, draws, now = Date.now()) {
  return Array.isArray(draws) && draws.length === 3 && draws.every((draw, i) =>
    validDraw(key, draw) && drawTimestamp(key, draws, i) <= now &&
    (!i || (Number(draws[i - 1].id) === Number(draw.id) + 1 &&
      drawTimestamp(key, draws, i - 1) > drawTimestamp(key, draws, i))));
}

// The live feed covers a single session. Only prepend it to a verified history
// if both the session and the consecutive draw number match.
export function appendLive(key, previous, payload, now = Date.now()) {
  const draws = previous?.draws;
  if (!usableHistory(key, draws, now)) return null;
  if (![0, '0'].includes(payload?.live) || !/^\d{1,6}$/.test(String(payload.lv))) return null;
  const { latest } = drawWindow(key, now);
  if (drawTimestamp(key, draws) !== drawWindow(key, latest - 1).latest ||
      Number(payload.lv) !== Number(draws[0].id) + 1) return null;
  const date = String(payload.date).split('-').reverse().join('-');
  const drawTime = key === 'lotto' ? `${payload.time}:00` : '18:00';
  const count = key === 'power' ? 7 : 6;
  const values = key === 'lotto' ? payload.numbers : Array.from({length: count}, (_, i) => payload[i + 1]);
  if (!Array.isArray(values) || values.length !== count || !values.every(n => /^\d{1,2}$/.test(String(n)))) return null;
  const numbers = values.map(Number);
  const main = numbers.slice(0, GAMES[key].count).sort((a, b) => a - b);
  const sourceUrl = SECONDARY_URLS[key];
  const draw = { id: String(payload.lv).padStart(5, '0'), date, drawTime, main,
    special: numbers[GAMES[key].count] ?? null, sourceUrl };
  if (!validDraw(key, draw) || (key === 'power' && !draw.special) || !isCurrent(key, [draw], now)) return null;
  const fetchedAt = new Date(now).toISOString();
  return { label: GAMES[key].label, source: 'XSMN.net', sourceUrl, fetchedAt,
    draws: [{ ...draw, firstSeenAt: fetchedAt }, ...draws.slice(0, 2)] };
}

export async function readLive(key, previous, signal) {
  const url = `https://www.xsmn.net/live/dai.php?id=${CHANNEL[key]}`;
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return appendLive(key, previous, await response.json());
}
