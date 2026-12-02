const DAY_MS = 86_400_000;
// All clients share the scheduled 03:00 Asia/Shanghai boundary, even overseas.
const REFRESH_OFFSET_MS = 5 * 3_600_000;

export function getCanvasVideoModelRefreshDay(now = Date.now()) {
  return Math.floor((now + REFRESH_OFFSET_MS) / DAY_MS);
}

export function getNextCanvasVideoModelRefresh(now = Date.now()) {
  return (getCanvasVideoModelRefreshDay(now) + 1) * DAY_MS - REFRESH_OFFSET_MS;
}
