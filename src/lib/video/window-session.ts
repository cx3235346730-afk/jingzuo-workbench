export type IndependentVideoWindowSession = {
  sessionId: string;
  inheritedTaskMustBeCleared: boolean;
};

/** A duplicated browser window inherits sessionStorage. Once another live
 * window confirms ownership of that id, the duplicate must get a fresh id and
 * must not reconnect to the original window's active analysis task. */
export function resolveIndependentVideoWindowSession(
  storedSessionId: string | null | undefined,
  isOwnedByAnotherWindow: boolean,
  createSessionId: () => string,
): IndependentVideoWindowSession {
  const existingSessionId = storedSessionId?.trim() ?? "";
  if (existingSessionId && !isOwnedByAnotherWindow) {
    return { sessionId: existingSessionId, inheritedTaskMustBeCleared: false };
  }
  return {
    sessionId: createSessionId(),
    inheritedTaskMustBeCleared: Boolean(existingSessionId && isOwnedByAnotherWindow),
  };
}
