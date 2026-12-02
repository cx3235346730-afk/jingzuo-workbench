export const reportZones = {
  "Asia/Shanghai": "北京时间", "America/Mexico_City": "墨西哥城时间",
  "America/Los_Angeles": "美国西部时间", "America/New_York": "美国东部时间", UTC: "UTC",
};
export type ReportZone = keyof typeof reportZones;
export type ChannelAccount = { id: number; name: string; username: string; region: string };
export type Metric = { value: number | null; note: string };
export type DailyReport = { views: Metric; orders: Metric };
export function moveDay(date: string, days: number) {
  const time = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) throw new Error("无效日期");
  return new Date(time + days * 86400000).toISOString().slice(0, 10);
}
export function calendarDay(zone: ReportZone, time = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: zone, year:"numeric", month:"2-digit", day:"2-digit" }).format(time);
}
export function dayWindow(date: string, zone: ReportZone) {
  const next = moveDay(date, 1);
  const formatter = new Intl.DateTimeFormat("en-US", { timeZone:zone, timeZoneName:"longOffset" });
  function midnight(day: string) {
    const utc = Date.parse(day + "T00:00:00Z");
    let guess = utc;
    for (let pass = 0; pass < 3; pass++) {
      const offset = formatter.formatToParts(guess).find(part => part.type === "timeZoneName")?.value ?? "GMT";
      const match = /GMT([+-])(\d{2}):(\d{2})/.exec(offset);
      const minutes = match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0;
      guess = utc - minutes * 60000;
    }
    return guess / 1000;
  }
  return { start_time: midnight(date), end_time: midnight(next) };
}
