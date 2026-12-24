export const GAMES = Object.freeze({
  lotto: { label: 'Lotto 5/35', max: 35, count: 5, specialMax: 12 },
  mega: { label: 'Mega 6/45', max: 45, count: 6, specialMax: 0 },
  power: { label: 'Power 6/55', max: 55, count: 6, specialMax: 0 },
});

export const formatNumber = value => String(value).padStart(2, '0');

export function pool(max, excluded = new Set()) {
  return Array.from({ length: max }, (_, i) => i + 1).filter(n => !excluded.has(n));
}

export function generateLines(gameId, count, mainExcluded = new Set(), specialExcluded = new Set(), uniqueLines = true, random = Math.random) {
  const game = GAMES[gameId];
  if (!game || !Number.isInteger(count) || count < 1 || count > 5) throw new Error('Vui lòng chọn hình thức và số dãy hợp lệ.');
  const mainPool = pool(game.max, mainExcluded);
  const specialPool = pool(game.specialMax, specialExcluded);
  const needed = game.count * (uniqueLines ? count : 1);
  if (mainPool.length < needed) {
    throw new Error(`Còn ${mainPool.length} số chính, cần ít nhất ${needed} số để tạo ${count} dãy${uniqueLines ? ' không lặp số chính' : ''}. Hãy bỏ bớt số loại trừ${uniqueLines && count > 1 ? ' hoặc tắt tùy chọn không lặp' : ''}.`);
  }
  if (game.specialMax && !specialPool.length) throw new Error('Bạn đã loại trừ cả 12 số phụ. Hãy bỏ chọn ít nhất một số phụ.');
  const sharedPool = [...mainPool];
  const take = list => list.splice(Math.floor(random() * list.length), 1)[0];
  return Array.from({ length: count }, () => {
    const currentPool = uniqueLines ? sharedPool : [...mainPool];
    const main = Array.from({ length: game.count }, () => take(currentPool)).sort((a, b) => a - b);
    // Lotto uses independent main and special pools: equal values are valid.
    const special = game.specialMax ? specialPool[Math.floor(random() * specialPool.length)] : null;
    return { main, special };
  });
}

export function validDraw(gameId, draw) {
  const game = GAMES[gameId];
  if (!game || !draw || typeof draw.id !== 'string' || !/^\d{1,12}$/.test(draw.id)) return false;
  if (typeof draw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(draw.date)) return false;
  const date = new Date(`${draw.date}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== draw.date) return false;
  if (!Array.isArray(draw.main) || draw.main.length !== game.count || new Set(draw.main).size !== game.count) return false;
  if (!draw.main.every(n => Number.isInteger(n) && n >= 1 && n <= game.max)) return false;
  if (game.specialMax && (!Number.isInteger(draw.special) || draw.special < 1 || draw.special > game.specialMax)) return false;
  if (gameId === 'power' && draw.special != null && (!Number.isInteger(draw.special) || draw.special < 1 || draw.special > 55 || draw.main.includes(draw.special))) return false;
  return true;
}

export function exclusionsFromDraws(gameId, draws) {
  const main = new Set();
  const special = new Set();
  for (const draw of draws) {
    if (!validDraw(gameId, draw)) throw new Error('Kết quả chưa hợp lệ, vui lòng tải lại dữ liệu.');
    draw.main.forEach(n => main.add(n));
    if (GAMES[gameId].specialMax) special.add(draw.special);
  }
  return { main, special };
}
