import { GAMES, validDraw } from './core.mjs';
import { drawHour, drawTimestamp, drawWindow } from './schedule.mjs';
import { usableHistory } from './live.mjs';

const REPOSITORY = 'https://raw.githubusercontent.com/vietvudanh/vietlott-data/master/data/';
export const HISTORY_URLS = {
  lotto: `${REPOSITORY}power535.jsonl`,
  mega: `${REPOSITORY}power645.jsonl`,
  power: `${REPOSITORY}power655.jsonl`,
};

// The public dataset contains complete dated history. Recovering several missed
// sessions needs three actual records, not guessed intermediate live results.
export function parseDataset(text, key, now = Date.now()) {
  if (!GAMES[key] || typeof text !== 'string' || text.length > 3_000_000) throw new Error('Invalid history response');
  const records = new Map();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const row = JSON.parse(line);
    if (!/^\d{1,8}$/.test(String(row.id))) throw new Error('Invalid history draw ID');
    const id = String(row.id).padStart(5, '0');
    if (!records.has(id)) records.set(id, []);
    records.get(id).push(row);
  }
  const latest = [...records.entries()].sort(([a], [b]) => Number(b) - Number(a)).slice(0, 3);
  const draws = latest.map(([id, versions]) => {
    const row = versions[0];
    if (versions.some(item => item.date !== row.date || JSON.stringify(item.result) !== JSON.stringify(row.result))) throw new Error('Conflicting history draw');
    const expected = GAMES[key].count + (key === 'mega' ? 0 : 1);
    if (!Array.isArray(row.result) || row.result.length !== expected || !row.result.every(Number.isInteger)) throw new Error('Incomplete history numbers');
    const draw = { id: String(row.id).padStart(5, '0'), date: row.date,
      main: row.result.slice(0, GAMES[key].count).sort((a, b) => a - b),
      special: key === 'mega' ? null : row.result.at(-1), sourceUrl: HISTORY_URLS[key] };
    if (!validDraw(key, draw)) throw new Error('Invalid history draw');
    return draw;
  });
  if (!usableHistory(key, draws, now)) throw new Error('History must contain three consecutive completed draws');
  if (draws.some((_, index) => {
    const timestamp = drawTimestamp(key, draws, index);
    return drawWindow(key, timestamp).latest !== timestamp;
  })) throw new Error('History does not match the draw schedule');
  return draws.map((draw, i) => ({ ...draw, drawTime: drawHour(key, draws, i) }));
}

export async function readHistory(key, signal) {
  const url = new URL(HISTORY_URLS[key]);
  url.searchParams.set('t', Date.now());
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal });
  if (!response.ok) throw new Error(`History HTTP ${response.status}`);
  const now = Date.now();
  return { label: GAMES[key].label, source: 'vietvudanh/vietlott-data', sourceUrl: HISTORY_URLS[key],
    fetchedAt: new Date(now).toISOString(), draws: parseDataset(await response.text(), key, now) };
}

export function preferHistory(key, previous, incoming, now = Date.now()) {
  if (!usableHistory(key, incoming?.draws, now)) return previous;
  if (!usableHistory(key, previous?.draws, now)) return incoming;
  if (Number(incoming.draws[0].id) < Number(previous.draws[0].id)) return previous;
  for (const draw of incoming.draws) {
    const known = previous.draws.find(item => Number(item.id) === Number(draw.id));
    if (known && (known.date !== draw.date || known.special !== draw.special ||
      JSON.stringify(known.main) !== JSON.stringify(draw.main))) return previous;
  }
  return incoming;
}
