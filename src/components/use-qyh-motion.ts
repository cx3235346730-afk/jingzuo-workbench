"use client";

import { useEffect, useLayoutEffect } from "react";

// SSR 安全的 layoutEffect:服务端用 useEffect(无 warning),客户端用 useLayoutEffect。
// 关键:用 useLayoutEffect 让 .is-visible 在浏览器首屏 paint 之前就加好,
// 避免 .qyh-reveal 元素先以 opacity:0 渲染再突然出现(即"刷新时闪一下")。
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function useQyhMotion(rootSelector = ".qyh-motion-root") {
  useIsomorphicLayoutEffect(() => {
    const observed = new WeakSet<Element>();
    let revealIndex = 0;

    if (!("IntersectionObserver" in window)) {
      document.querySelectorAll<HTMLElement>(".qyh-reveal").forEach((item) => item.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.12 },
    );

    const observeItem = (item: HTMLElement) => {
      // 元素可能被多个 .qyh-motion-root 容器共享(例如 workspace 切换时根容器被替换,
      // 旧的 is-visible 不会带到新 DOM 节点)。所以已观察过的判定基于"当前节点是否已可见",
      // 而不是用 WeakSet 永久标记——否则切回首页时新挂载的 reveal 元素会被跳过。
      if (item.classList.contains("is-visible")) return;
      if (!observed.has(item)) {
        observed.add(item);
        if (!item.style.getPropertyValue("--reveal-delay")) {
          item.style.setProperty("--reveal-delay", `${Math.min(revealIndex % 6, 5) * 70}ms`);
        }
        revealIndex += 1;
      }
      // 已经在视口内的元素立即标记可见(不等 IntersectionObserver 异步回调),
      // 避免 workspace 切换回来时短暂不可见。
      const rect = item.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
        item.classList.add("is-visible");
        return;
      }
      // 视口外的元素交给 IntersectionObserver,滚动进入时再触发。
      observer.observe(item);
    };

    const observeAll = () => {
      // 用 document 全局扫描,而不是依赖一次性捕获的 root。
      // 这样当 .qyh-motion-root 容器被卸载/重挂载(如 workspace 切换)时,
      // 新出现的 .qyh-reveal 元素也能被正确观察并加 is-visible。
      const roots = document.querySelectorAll<HTMLElement>(rootSelector);
      if (roots.length === 0) return;
      roots.forEach((root) => {
        root.querySelectorAll<HTMLElement>(".qyh-reveal").forEach(observeItem);
      });
    };

    observeAll();

    // 监听整个 body 的子树变化:捕获 root 容器替换、新 section 动态挂载等场景。
    const mutationObserver = new MutationObserver(observeAll);
    mutationObserver.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutationObserver.disconnect();
    };
  }, [rootSelector]);
}
