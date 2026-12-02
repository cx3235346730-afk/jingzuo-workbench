"use client";

// React Bits-inspired adaptations. Attribution: editorial-motion.NOTICE.txt.
// Native observers/CSS and SVG keep the homepage free of animation dependencies.
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { initEditorialReveals } from "@/lib/ui/editorial-reveals";
import styles from "./editorial-motion.module.css";

export const editorialMotionScope = styles.scope;

export function useEditorialMotion(container: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = container.current;
    if (!root) return;
    return initEditorialReveals(root);
  }, [container]);
}

export function SpotlightLink({ href, children, delay = 0 }: { href: string; children: ReactNode; delay?: number }) {
  const gradientId = `spotlight-${useId().replaceAll(":", "")}`;
  const [position, setPosition] = useState({ x: 50, y: 50 });
  const reducedMotion = useRef(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { reducedMotion.current = query.matches; };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return <Link href={href} className={styles.spotlight} data-reveal="rise" data-reveal-delay={delay} onPointerMove={event => {
    if (event.pointerType !== "mouse" || reducedMotion.current) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    setPosition({
      x: Math.max(0, Math.min(100, (event.clientX - bounds.left) / bounds.width * 100)),
      y: Math.max(0, Math.min(100, (event.clientY - bounds.top) / bounds.height * 100)),
    });
  }}>
    <svg className={styles.spotlightOverlay} data-spotlight-overlay="" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs><radialGradient id={gradientId} gradientUnits="userSpaceOnUse" cx={position.x} cy={position.y} r={65}><stop offset="0" stopColor="#222" stopOpacity=".09" /><stop offset="1" stopColor="#222" stopOpacity="0" /></radialGradient></defs>
      <rect width={100} height={100} fill={`url(#${gradientId})`} />
    </svg>
    {children}
  </Link>;
}
