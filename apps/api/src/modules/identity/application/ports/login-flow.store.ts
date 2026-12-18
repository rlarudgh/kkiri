export type LoginClient = 'web' | 'mobile' | 'admin';

export interface OAuthState {
  next: string;
  client: LoginClient;
  codeChallenge?: string;
  platform?: 'ios' | 'android';
}

export interface MobileCode {
  token: string;
  codeChallenge: string;
}

/** Short-lived, single-use values of the OAuth flow. `take*` reads and deletes atomically. */
export abstract class LoginFlowStore {
  abstract saveState(state: string, value: OAuthState, ttlSec: number): Promise<void>;
  abstract takeState(state: string): Promise<OAuthState | null>;
  abstract saveMobileCode(code: string, value: MobileCode, ttlSec: number): Promise<void>;
  abstract takeMobileCode(code: string): Promise<MobileCode | null>;
}
