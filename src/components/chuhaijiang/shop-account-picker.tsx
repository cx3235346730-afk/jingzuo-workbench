"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { platformNames, type DirectoryTarget, type PublishDirectory } from "@/lib/chuhaijiang/batch-publish";

type Props = { directory: PublishDirectory; ids: number[]; onChange: (ids: number[]) => void };
const unassigned = "未分类";
const other = "其他平台账号";
type BindingGroup = { name: string; bindings: DirectoryTarget[] };

function groupBindings(targets: DirectoryTarget[]) {
  const stores = new Map<string, Map<string, BindingGroup>>();
  for (const target of targets) {
    const store = target.store ?? (target.platform.startsWith("tiktok") ? unassigned : other);
    const accounts = stores.get(store) ?? new Map<string, BindingGroup>();
    const key = target.username ? "@" + target.username : target.group ? target.name : "id:" + target.id;
    const account = accounts.get(key) ?? { name: target.name, bindings: [] };
    account.bindings.push(target);
    accounts.set(key, account);
    stores.set(store, accounts);
  }
  return stores;
}

export function ShopAccountPicker({ directory, ids, onChange }: Props) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const [preferred, setPreferred] = useState("tiktok");
  const prefix = useId();
  const selected = new Set(ids);
  const groups = groupBindings(directory.targets);
  const all = [...groups.values()].flatMap(accounts => [...accounts.values()]);
  function routeFor(account: BindingGroup, platform: string) {
    const routes = account.bindings.filter(t => t.platform === platform);
    const choices = routes.length ? routes : account.bindings;
    return choices.find(t => selected.has(t.id)) ?? choices[0]!;
  }
  function chooseRoute(account: BindingGroup, next?: number) {
    const routes = new Set(account.bindings.map(t => t.id));
    const remaining = ids.filter(id => !routes.has(id));
    onChange(next === undefined ? remaining : [...remaining, next]);
  }
  function changePreference(platform: string) {
    setPreferred(platform);
    onChange(all.filter(account => account.bindings.some(t => selected.has(t.id))).map(account => routeFor(account,platform).id));
  }
  return <div className="chj-store-picker">
    {all.some(account => account.bindings.length > 1) && <label className="chj-store-route">双通道账号优先使用
      <select value={preferred} onChange={e => changePreference(e.target.value)}>
        <option value="tiktok">TikTok 普通视频</option><option value="tiktok-shop-pc">TikTok Shop 挂车视频</option>
      </select></label>}
    <div className="chj-store-selection"><span aria-live="polite">已选 <b>{ids.length}</b> 个账号</span>
      {!!ids.length && <button type="button" className="chj-link" onClick={() => onChange([])}>清空选择</button>}</div>
    {[...directory.stores, ...[unassigned, other].filter(key => groups.has(key)).map(store => ({ store, total: 0 }))].map(({ store, total }) => {
      const accounts = [...(groups.get(store)?.values() ?? [])];
      const chosen = accounts.filter(account => account.bindings.some(t => selected.has(t.id)));
      const open = expanded.includes(store);
      const title = total ? store + "店" : store;
      const sorted = accounts.sort((a, b) => (a.bindings[0].group ?? "").localeCompare(b.bindings[0].group ?? "") || a.name.localeCompare(b.name));
      const controlledId = prefix + "-" + store;
      return <div className="chj-store" key={store}>
        <div className="chj-store-bar">
          <button type="button" className="chj-store-expand" aria-label={(open ? "收起" : "展开") + title} aria-expanded={open} aria-controls={controlledId}
            onClick={() => setExpanded(open ? expanded.filter(key => key !== store) : [...expanded, store])}>
            <ChevronDown size={15} aria-hidden="true"/><b>{title}</b>
          </button>
          <small>{total ? accounts.length + " / " + total + " 个可选" : accounts.length + " 个"}</small>
          {!!chosen.length && <span className="chj-store-chosen">已选 {chosen.length}</span>}
          {!!total && <button type="button" className="chj-store-select" disabled={!accounts.length} aria-label={"只选" + title}
            onClick={() => onChange(accounts.map(account => routeFor(account, preferred).id))}>只选这家店</button>}
        </div>
        <div id={controlledId} hidden={!open} className="chj-store-body">
          {!accounts.length && <small>当前绑定账号中没有匹配到这家店的可发布账号。</small>}
          <div className="chj-store-accounts">{sorted.map(account => {
            const current = account.bindings.find(t => selected.has(t.id));
            const target = current ?? routeFor(account, preferred);
            return <div className="chj-store-account" key={account.bindings[0].id}>
              <label><input type="checkbox" checked={!!current} onChange={() => chooseRoute(account, current ? undefined : target.id)} />
                <span>{account.name}{(!total || account.bindings.length === 1) && <small>{platformNames[target.platform]}</small>}</span></label>
              {account.bindings.length > 1 && <select aria-label={account.name + "的发布通道"} disabled={!current} value={target.id}
                onChange={e => chooseRoute(account, Number(e.target.value))}>
                {account.bindings.map(t => <option key={t.id} value={t.id}>{platformNames[t.platform]}{account.bindings.filter(b => b.platform === t.platform).length > 1 ? " · "+t.id : ""}</option>)}
              </select>}
            </div>;
          })}</div>
        </div>
      </div>;
    })}
  </div>;
}
