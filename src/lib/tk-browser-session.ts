export const tkBrowserCookie = "tk-desk-browser";
export const validBrowserToken = (value?: string) => /^[a-f0-9]{64}$/.test(value ?? "");

export function browserDeskEnabled() {
  return process.env.TK_DESK_ACCESS === "browser" && Boolean(process.env.TK_SUPABASE_URL);
}
