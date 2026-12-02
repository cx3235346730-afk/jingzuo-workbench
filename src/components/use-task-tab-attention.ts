"use client";

import { useCallback, useEffect } from "react";
import {
  shouldShowTaskTabAttention,
  taskTabAttentionAttribute,
  taskTabAttentionFaviconHref,
} from "@/lib/video/task-tab-attention";

function findAttentionFavicon() {
  return document.head.querySelector<HTMLLinkElement>(`link[${taskTabAttentionAttribute}="true"]`);
}

/** Shows a bright green favicon only in the window whose task completed while
 * it was in the background. Returning to that window removes the marker. */
export function useTaskTabAttention() {
  const clearTaskTabAttention = useCallback(() => {
    findAttentionFavicon()?.remove();
  }, []);

  const requestTaskTabAttention = useCallback(() => {
    if (!shouldShowTaskTabAttention(document.visibilityState, document.hasFocus())) return;

    const favicon = findAttentionFavicon() ?? document.createElement("link");
    favicon.rel = "icon";
    favicon.type = "image/svg+xml";
    favicon.href = taskTabAttentionFaviconHref;
    favicon.setAttribute("sizes", "any");
    favicon.setAttribute(taskTabAttentionAttribute, "true");
    // Appending last gives the temporary marker priority over the normal icon.
    document.head.appendChild(favicon);
  }, []);

  useEffect(() => {
    const clearWhenVisible = () => {
      if (document.visibilityState === "visible") clearTaskTabAttention();
    };

    document.addEventListener("visibilitychange", clearWhenVisible);
    window.addEventListener("focus", clearTaskTabAttention);
    window.addEventListener("pageshow", clearWhenVisible);

    return () => {
      document.removeEventListener("visibilitychange", clearWhenVisible);
      window.removeEventListener("focus", clearTaskTabAttention);
      window.removeEventListener("pageshow", clearWhenVisible);
      clearTaskTabAttention();
    };
  }, [clearTaskTabAttention]);

  return requestTaskTabAttention;
}
