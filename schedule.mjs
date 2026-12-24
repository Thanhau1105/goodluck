// One source of truth for both the scheduled collector and the browser.
// Vietnam observes UTC+7 throughout the year. Weekday 0 is Sunday.
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const OFFSET = 7 * HOUR;
export const SCHEDULE = {
  lotto: { days: [0, 1, 2, 3, 4, 5, 6], hours: [13, 21], label: '13h và 21h hằng ngày' },
  mega: { days: [3, 5, 0], hours: [18], label: '18h thứ Tư, thứ Sáu và Chủ nhật' },
  power: { days: [2, 4, 6], hours: [18], label: '18h thứ Ba, thứ Năm và thứ Bảy' },
};

export function drawWindow(key, now = Date.now()) {
  const { days, hours } = SCHEDULE[key];
  const midnight = Math.floor((Number(now) + OFFSET) / DAY) * DAY - OFFSET;
  let latest;
  for (let day = -7; day <= 7; day++) {
    const date = midnight + day * DAY;
    if (!days.includes(new Date(date + OFFSET).getUTCDay())) continue;
    for (const hour of hours) {
      const slot = date + hour * HOUR;
      if (slot > now) return { latest, next: slot };
      latest = slot;
    }
  }
}

export function drawHour(key, draws, index = 0) {
  const draw = draws[index];
  if (draw?.drawTime) return draw.drawTime;
  if (key !== 'lotto') return '18:00';
  // Official history supplies consecutive draws but only a calendar date.
  // In descending order the later of two on the same date is the 21h session.
  if (draws[index + 1]?.date === draw.date) return '21:00';
  if (draws[index - 1]?.date === draw.date || index === 0) return '13:00';
  return '21:00';
}

export function drawTimestamp(key, draws, index = 0) {
  if (!draws?.[index]) return NaN;
  return Date.parse(`${draws[index].date}T${drawHour(key, draws, index)}:00+07:00`);
}

export function isCurrent(key, draws, now = Date.now()) {
  return drawTimestamp(key, draws) === drawWindow(key, now).latest;
}

export function slotLabel(timestamp) {
  const iso = new Date(timestamp + OFFSET).toISOString();
  return `${iso.slice(11, 13)}h ngày ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}
