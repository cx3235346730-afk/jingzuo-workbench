"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { ArrowUpRight, ChartNoAxesColumn, Folder, House, LayoutGrid, Menu, Moon, PanelsTopLeft, Search, Sun, X } from "lucide-react";
import { StudioBrandMark } from "./studio-brand-mark";
import { useTheme } from "./use-system-color-scheme";
import styles from "./studio-site-header.module.css";

type Destination = "home" | "library" | "canvas" | "market";
const destinations = [
  { id: "home", label: "创作工作台", href: "/?view=home", icon: LayoutGrid },
  { id: "library", label: "作品库", href: "/?view=library", icon: Folder },
  { id: "canvas", label: "自由画布", href: "/?view=canvas", icon: PanelsTopLeft },
  { id: "market", label: "市场洞察", href: "/?view=market", icon: ChartNoAxesColumn },
] as const;

export function StudioSiteHeader({ transparent = false, workspace = false, active = "home", onNavigate, onSearch, onOpenWorkspaceNavigation, workspaceNavigationOpen = false, workspaceNavigationRef, primaryAction }: {
  transparent?: boolean;
  workspace?: boolean;
  active?: Destination;
  onNavigate?: (destination: Destination) => void;
  onSearch?: () => void;
  onOpenWorkspaceNavigation?: () => void;
  workspaceNavigationOpen?: boolean;
  workspaceNavigationRef?: Ref<HTMLButtonElement>;
  primaryAction?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { cycleMode } = useTheme();
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); menuButton.current?.focus(); }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  const navigation = (mobile = false) => <>
    <Link href={workspace ? "/" : "#"} className={!workspace ? styles.current : undefined} aria-current={!workspace ? "page" : undefined} onClick={() => setOpen(false)}>{workspace && !mobile && <House className={styles.railIcon} size={21} aria-hidden="true" />}首页{mobile && <ArrowUpRight size={18} />}</Link>
    {destinations.map(item => <Link key={item.id} href={item.href} className={workspace && active === item.id ? styles.current : undefined} aria-current={workspace && active === item.id ? "page" : undefined} onClick={event => {
      setOpen(false);
      // Preserve mounted tool sessions and normal modified-link browser behavior.
      if (onNavigate && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onNavigate(item.id); }
    }}>{workspace && !mobile && <item.icon className={styles.railIcon} size={21} aria-hidden="true" />}{item.label}{mobile && <ArrowUpRight size={18} />}</Link>)}
  </>;
  return <div className={`${styles.shell} ${workspace ? "studio-site-chrome" : ""} ${transparent ? styles.transparent : styles.solid} ${primaryAction ? styles.withPrimaryAction : ""}`}>
    <header className={styles.header}>
      <Link href="/" className={styles.brand} aria-label="内部工作台首页"><StudioBrandMark className={styles.logo} /><span className={styles.name}>内部工作台<span>INTERNAL WORKBENCH</span></span></Link>
      <nav className={styles.navigation} aria-label="主导航">{navigation()}</nav>
      <div className={styles.actions}>
        {onSearch && <button type="button" className={styles.themeToggle} aria-label="搜索工具与作品" title="搜索工具与作品 · Ctrl / ⌘ K" onClick={onSearch}><Search size={19} /></button>}
        <button type="button" className={styles.themeToggle} aria-label="切换浅色或深色模式" title="切换浅色或深色模式" onClick={cycleMode}>
          <span className={styles.themeLightAction} aria-hidden="true"><Moon size={18} /></span>
          <span className={styles.themeDarkAction} aria-hidden="true"><Sun size={18} /></span>
        </button>
        {workspace && onOpenWorkspaceNavigation && <button ref={workspaceNavigationRef} className={styles.workspaceMenu} aria-label="打开工作台导航" aria-expanded={workspaceNavigationOpen} aria-controls="studio-tool-navigation" onClick={() => { setOpen(false); onOpenWorkspaceNavigation(); }}><LayoutGrid size={20} /></button>}
        <button ref={menuButton} className={styles.menu} aria-label={open ? "关闭菜单" : "打开菜单"} aria-expanded={open} aria-controls="studio-site-mobile-navigation" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        {primaryAction}
      </div>
    </header>
    {open && <nav id="studio-site-mobile-navigation" className={styles.mobile} aria-label="移动导航">{navigation(true)}</nav>}
  </div>;
}
