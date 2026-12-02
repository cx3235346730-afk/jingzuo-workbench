export const officeOrigin = "https://192.0.2.21";
export const officeHostOrigin = "http://127.0.0.1:15424";
export const sharedOfficeOrigin = "http://192.0.2.21";
export const officeWebsitePort = 3019;
const websiteHosts = new Set(["192.0.2.21", "localhost", "127.0.0.1", "[::1]"].map(host => host + ":" + officeWebsitePort));

export function isOfficeWebsiteHost(host?: string | null) {
  return websiteHosts.has(host?.toLowerCase() ?? "");
}
export type OfficeScope = "reports" | "publish";
