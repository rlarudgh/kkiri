/** The authenticated caller, attached to the request by the identity context's AuthGuard. */
export interface AuthUser {
  id: string;
  /** How the session token arrived; cookie requests get CSRF (Origin) checks. */
  via: 'cookie' | 'bearer';
  /** Platform the session was issued for; `admin` only via the admin console login. */
  platform: 'web' | 'ios' | 'android' | 'admin';
  /** SHA-256 of the session token, used for logout. */
  sessionKey: string;
}
