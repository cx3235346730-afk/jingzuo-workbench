// Supply the TikTok handles and groups authorized for this installation.
const stores = {
  A: { A1: ["demo_store_alpha"] },
  B: { B1: ["demo_store_beta"] },
};

const roster = new Map<string, { store: string; group: string; label: string }>();
export const storeCounts = Object.entries(stores).map(([store, groups]) => {
  let total = 0;
  for (const [group, handles] of Object.entries(groups)) {
    for (const handle of handles) {
      if (roster.has(handle)) throw new Error("重复的店铺账号 " + handle);
      roster.set(handle, { store, group, label: handle + "（" + group + "）" });
      total++;
    }
  }
  return { store, total };
});

export function normalizeTikTokUsername(username?: string | null) {
  return username?.trim().replace(/^@/, "").toLowerCase() ?? "";
}

export function shopAccount(username?: string | null) {
  return roster.get(normalizeTikTokUsername(username));
}
