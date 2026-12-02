import type { Persona } from "./persona";
import type { ChatSession } from "./chat";

/**
 * The shape persisted in `data/qyh-workspace.json` and exchanged with
 * `/api/workspace`. Mirrors the server-side `WorkspaceState` but without the
 * implementation details, so the client never imports server modules.
 *
 * `schemaVersion` is forward-compatible metadata written by the server; clients
 * read it but never rely on it for rendering.
 */
export type WorkspaceSyncState = {
  sessions: ChatSession[];
  personas: Persona[];
  personasReady?: boolean;
  customPersonas: Persona[];
  customPersonasReady?: boolean;
  updatedAt: number;
};
