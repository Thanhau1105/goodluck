import { GAMES, formatNumber, generateLines, validDraw, exclusionsFromDraws } from './core.mjs';

const $ = id => document.getElementById(id);
const STORAGE_KEY = 'goodluck.preferences.v2';
const DATA_KEY = 'goodluck.results.v1';
const states = Object.fromEntries(Object.keys(GAMES).map(id => [id, { main: new Set(), special: new Set(), selectedDraws: new Set() }]));
let gameId = 'lotto';
let snapshot = null;
let resultLines = [];
let loading = false;
let networkFailed = false;
let toastTimer;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function safeRead(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function safeWrite(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing still works in memory. */ }
}

function restorePreferences() {
  const saved = safeRead(STORAGE_KEY);
  if (!saved) return;
  if (GAMES[saved.gameId]) gameId = saved.gameId;
  for (const [id, state] of Object.entries(states)) {
    for (const [key, max] of [['main', GAMES[id].max], ['special', GAMES[id].specialMax]]) {
      const values = saved.exclusions?.[id]?.[key];
      if (Array.isArray(values)) state[key] = new Set(values.filter(n => Number.isInteger(n) && n >= 1 && n <= max));
    }
  }
  if (Number.isInteger(saved.lineCount) && saved.lineCount >= 1 && saved.lineCount <= 5) $('line-count').value = saved.lineCount;
  if (typeof saved.uniqueLines === 'boolean') $('unique-lines').checked = saved.uniqueLines;
}

function savePreferences() {
  safeWrite(STORAGE_KEY, {
    gameId, lineCount: Number($('line-count').value), uniqueLines: $('unique-lines').checked,
    exclusions: Object.fromEntries(Object.entries(states).map(([id, state]) => [id, { main: [...state.main], special: [...state.special] }])),
  });
}

function notify(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
}

function hideResults() {
  $('results-section').hidden = true;
  $('form-message').textContent = '';
  resultLines = [];
}

function updateExclusions() {
  const state = states[gameId];
  for (const button of $('grids-container').querySelectorAll('button[data-number]')) {
    const excluded = state[button.dataset.pool].has(Number(button.dataset.number));
    button.classList.toggle('is-excluded', excluded);
    button.setAttribute('aria-pressed', String(excluded));
  }
  $('exclusion-summary').textContent = state.main.size || state.special.size
    ? `Đã loại ${state.main.size} số chính${GAMES[gameId].specialMax ? ` · ${state.special.size} số phụ` : ''}`
    : 'Chưa loại trừ số nào';
  $('clear-exclusions').disabled = !state.main.size && !state.special.size && !state.selectedDraws.size;
  savePreferences();
}

function renderGrids() {
  const game = GAMES[gameId];
  document.querySelector('.game-note').hidden = gameId !== 'lotto';
  const container = $('grids-container');
  container.replaceChildren();
  container.classList.toggle('has-special', Boolean(game.specialMax));
  for (const [kind, max, title] of [['main', game.max, `Số chính · 01–${game.max}`], ['special', game.specialMax, 'Số phụ · 01–12']]) {
    if (!max) continue;
    const panel = element('section', `number-panel${kind === 'special' ? ' special-panel' : ''}`);
    panel.append(element('h3', 'panel-heading', title));
    const grid = element('div', 'number-grid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', `Chọn ${kind === 'main' ? 'số chính' : 'số phụ'} muốn loại trừ`);
    for (let n = 1; n <= max; n++) {
      const button = element('button', 'number-button', formatNumber(n));
      button.type = 'button';
      button.dataset.number = n;
      button.dataset.pool = kind;
      button.setAttribute('aria-label', `Loại trừ số ${kind === 'special' ? 'phụ ' : ''}${formatNumber(n)}`);
      button.addEventListener('click', () => {
        const excluded = states[gameId][kind];
        excluded.has(n) ? excluded.delete(n) : excluded.add(n);
        hideResults();
        updateExclusions();
      });
      grid.append(button);
    }
    panel.append(grid);
    container.append(panel);
  }
  updateExclusions();
}

function addBalls(container, main, special = null, powerBonus = false) {
  main.forEach(n => container.append(element('span', 'ball', formatNumber(n))));
  // The special number is always appended AFTER all main numbers.
  if (special != null) {
    const ball = element('span', 'ball special', formatNumber(special));
    ball.setAttribute('aria-label', `${powerBonus ? 'Số Power' : 'Số phụ'} ${formatNumber(special)}`);
    ball.title = powerBonus ? 'Số Power: không thêm vào số loại trừ' : 'Số phụ';
    container.append(ball);
  }
}

function drawDate(date) {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

function sourceLink(url, text) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || !['vietlott.vn', 'www.vietlott.vn', 'xsmn.net', 'www.xsmn.net'].includes(parsed.hostname)) return null;
    const link = element('a', 'inline-link', text);
    link.href = parsed.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch { return null; }
}

function currentDraws() {
  const draws = snapshot?.games?.[gameId]?.draws;
  return Array.isArray(draws) ? draws.filter(draw => validDraw(gameId, draw)).slice(0, 3) : [];
}

function mergeSnapshot(data, previous) {
  const games = {};
  const updateErrors = { ...data.updateErrors };
  let validGames = 0;
  for (const id of Object.keys(GAMES)) {
    const entry = data.games?.[id];
    const draws = entry?.draws;
    if (Array.isArray(draws) && draws.length === 3 && draws.every(draw => validDraw(id, draw)) && new Set(draws.map(draw => draw.id)).size === 3) {
      games[id] = entry;
      validGames++;
    } else {
      if (previous?.games?.[id]) games[id] = previous.games[id];
      updateErrors[id] = 'Dữ liệu tải về chưa đầy đủ. Đang giữ bản đã lưu.';
    }
  }
  if (!validGames) throw new Error('Invalid data');
  return { ...data, games, updateErrors };
}

function selectionChanged() {
  const count = states[gameId].selectedDraws.size;
  $('apply-draws').disabled = !count;
  $('apply-draws').textContent = count ? `Thêm số từ ${count} kỳ đã chọn` : 'Chọn kỳ để thêm số';
  $('clear-draw-selection').disabled = !count;
  updateExclusions();
}

function renderRecent() {
  const gameData = snapshot?.games?.[gameId];
  const draws = currentDraws();
  const selected = states[gameId].selectedDraws;
  for (const id of selected) if (!draws.some(draw => draw.id === id)) selected.delete(id);
  $('recent-draws').replaceChildren();
  for (const draw of draws) {
    const card = element('label', 'draw-card');
    const input = element('input');
    input.type = 'checkbox';
    input.value = draw.id;
    input.checked = selected.has(draw.id);
    input.setAttribute('aria-label', `Chọn kỳ ${draw.id}, ngày ${drawDate(draw.date)}`);
    input.addEventListener('change', () => {
      input.checked ? selected.add(draw.id) : selected.delete(draw.id);
      selectionChanged();
    });
    const content = element('span', 'draw-card-content');
    const meta = element('span', 'draw-meta');
    meta.append(element('strong', '', `Kỳ #${draw.id}`), element('span', '', drawDate(draw.date)));
    const balls = element('span', 'draw-balls');
    addBalls(balls, draw.main, draw.special, gameId === 'power');
    content.append(meta, balls);
    card.append(input, content);
    $('recent-draws').append(card);
  }
  const fetchedAt = new Date(gameData?.fetchedAt);
  const hasTimestamp = Number.isFinite(fetchedAt.getTime());
  const stale = !hasTimestamp || Date.now() - fetchedAt.getTime() > 26 * 60 * 60 * 1000;
  const sourceError = Boolean(snapshot?.updateErrors?.[gameId]);
  const status = $('recent-status');
  status.classList.toggle('error', (!draws.length && !loading) || (draws.length > 0 && (stale || networkFailed || sourceError)));
  if (!draws.length) status.textContent = loading ? 'Đang tải kết quả…' : 'Chưa tải được kết quả. Bạn vẫn có thể chọn số loại trừ thủ công.';
  else if (networkFailed) status.textContent = 'Đang dùng bản đã lưu. Chưa kết nối được để kiểm tra dữ liệu mới.';
  else if (sourceError || stale) status.textContent = 'Dữ liệu có thể chưa mới nhất. Hãy kiểm tra ngày mở thưởng trước khi chọn.';
  else status.textContent = `${draws.length} kỳ gần nhất đã có trong dữ liệu · Chọn 1–3 kỳ để loại trừ.`;
  $('source-note').replaceChildren();
  if (draws.length) {
    const sourceName = gameData?.source === 'XSMN.net' ? 'XSMN.net' : 'Vietlott';
    const link = sourceLink(gameData?.sourceUrl, `Nguồn: ${sourceName}`);
    if (link) $('source-note').append(link);
    if (hasTimestamp) $('source-note').append(document.createTextNode(` · Kiểm tra ${new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(fetchedAt)} (giờ VN).`));
    if (sourceName !== 'Vietlott') $('source-note').append(document.createTextNode(' Nguồn dự phòng khi Vietlott không truy cập được.'));
    if (gameId === 'power') $('source-note').append(document.createTextNode(' Bóng vàng là số Power; chỉ 6 số chính được thêm vào loại trừ.'));
  }
  selectionChanged();
}

async function loadResults() {
  if (loading) return;
  loading = true;
  $('retry-results').disabled = true;
  $('retry-results').setAttribute('aria-busy', 'true');
  renderRecent();
  try {
    const response = await fetch(`./data/results.json?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('Fetch failed');
    const data = await response.json();
    if (!data?.games) throw new Error('Invalid data');
    snapshot = mergeSnapshot(data, snapshot);
    safeWrite(DATA_KEY, snapshot);
    networkFailed = false;
  } catch {
    networkFailed = true;
  } finally {
    loading = false;
    $('retry-results').disabled = false;
    $('retry-results').removeAttribute('aria-busy');
    renderRecent();
  }
}

$('lottery-type').addEventListener('change', event => {
  gameId = event.target.value;
  hideResults();
  renderGrids();
  renderRecent();
});
for (const id of ['line-count', 'unique-lines']) $(id).addEventListener('change', () => { hideResults(); savePreferences(); });
$('clear-exclusions').addEventListener('click', () => {
  states[gameId].main.clear();
  states[gameId].special.clear();
  states[gameId].selectedDraws.clear();
  hideResults();
  renderRecent();
  updateExclusions();
  notify('Đã xóa toàn bộ số loại trừ của hình thức này.');
});
$('clear-draw-selection').addEventListener('click', () => {
  states[gameId].selectedDraws.clear();
  renderRecent();
});
$('apply-draws').addEventListener('click', () => {
  const selected = currentDraws().filter(draw => states[gameId].selectedDraws.has(draw.id));
  if (!selected.length) return;
  try {
    const imported = exclusionsFromDraws(gameId, selected);
    imported.main.forEach(n => states[gameId].main.add(n));
    imported.special.forEach(n => states[gameId].special.add(n));
    hideResults();
    updateExclusions();
    notify(`Đã thêm số từ ${selected.length} kỳ vào bảng loại trừ.`);
  } catch (error) { notify(error.message); }
});
$('retry-results').addEventListener('click', loadResults);
$('generate-button').addEventListener('click', () => {
  try {
    const state = states[gameId];
    resultLines = generateLines(gameId, Number($('line-count').value), state.main, state.special, $('unique-lines').checked);
    $('results-list').replaceChildren();
    resultLines.forEach((line, i) => {
      const row = element('div', 'result-row');
      row.append(element('span', 'result-label', `Dãy ${String.fromCharCode(65 + i)}`));
      const balls = element('div', 'balls-flex');
      addBalls(balls, line.main, line.special);
      row.append(balls);
      $('results-list').append(row);
    });
    $('form-message').textContent = `Đã tạo ${resultLines.length} dãy ${GAMES[gameId].label}.`;
    $('form-message').classList.remove('error');
    $('results-section').hidden = false;
    $('results-section').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
  } catch (error) {
    hideResults();
    $('form-message').textContent = error.message;
    $('form-message').classList.add('error');
    notify(error.message);
  }
});
$('copy-results').addEventListener('click', async () => {
  const text = `${GAMES[gameId].label}\n${resultLines.map((line, i) => `Dãy ${String.fromCharCode(65 + i)}: ${line.main.map(formatNumber).join(' ')}${line.special != null ? ` + ${formatNumber(line.special)}` : ''}`).join('\n')}`;
  try {
    await navigator.clipboard.writeText(text);
    notify('Đã sao chép các dãy số.');
  } catch {
    notify('Chưa sao chép được. Bạn có thể nhấn giữ các dãy số để chọn và sao chép.');
  }
});

restorePreferences();
$('lottery-type').value = gameId;
snapshot = safeRead(DATA_KEY);
renderGrids();
renderRecent();
loadResults();
