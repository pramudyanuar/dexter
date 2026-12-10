const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export function dailyDate(now = Date.now()) {
  return new Date(now + WIB_OFFSET_MS).toISOString().slice(0, 10);
}
