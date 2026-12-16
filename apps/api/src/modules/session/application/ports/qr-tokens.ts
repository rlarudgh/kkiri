/** Rotating token shown as a QR code on the owner's screen for offline check-in. */
export abstract class QrTokens {
  abstract current(sessionId: string, now: Date): { token: string; expiresAt: Date };
  /** Accepts the current and the previous window, so a scan at the boundary still works. */
  abstract verify(sessionId: string, token: string, now: Date): boolean;
}
