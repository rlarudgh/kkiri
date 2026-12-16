/** The authenticated caller, attached to the request by the identity context's AuthGuard. */
export interface AuthUser {
  id: string;
  /** How the session token arrived; cookie requests get CSRF (Origin) checks. */
  via: 'cookie' | 'bearer';
  /** SHA-256 of the session token, used for logout. */
  sessionKey: string;
}
