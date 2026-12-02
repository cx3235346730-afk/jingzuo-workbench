"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useVideoModelAccess } from "@/hooks/use-video-model-access";

const AccessContext = createContext<ReturnType<typeof useVideoModelAccess>>({ local: null, cloud: null, refresh: () => {} });

export function VideoModelAccessProvider({ children }: { children: ReactNode }) {
  const access = useVideoModelAccess();
  return <AccessContext.Provider value={access}>{children}</AccessContext.Provider>;
}

export function useModelAccess() { return useContext(AccessContext); }
