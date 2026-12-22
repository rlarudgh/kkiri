import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { config } from './config';
import { challengeFor, verifierFrom } from './pkce';
import { parseUrl } from './routing';

export type LoginResult =
  { kind: 'ok'; token: string } | { kind: 'error'; error: string } | { kind: 'cancel' };

/**
 * GitHub login in the system auth sheet (ASWebAuthenticationSession / Custom Tabs), never inside
 * the webview. Uses the API's mobile PKCE flow and returns the session token.
 */
export async function nativeGithubLogin(): Promise<LoginResult> {
  const verifier = verifierFrom(Crypto.getRandomBytes(32));
  const challenge = await challengeFor(verifier, (data) =>
    Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data),
  );
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const result = await WebBrowser.openAuthSessionAsync(
    `${config.api}/auth/github?client=mobile&code_challenge=${challenge}&platform=${platform}`,
    config.callback,
  );
  if (result.type !== 'success') return { kind: 'cancel' };

  const { query } = parseUrl(result.url) ?? { query: {} as Record<string, string> };
  if (query.error) return { kind: 'error', error: query.error };
  if (!query.code) return { kind: 'error', error: 'invalid_callback' };

  const res = await fetch(`${config.api}/auth/mobile/exchange`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ code: query.code, codeVerifier: verifier }),
  });
  if (!res.ok) return { kind: 'error', error: 'exchange_failed' };
  const { token } = (await res.json()) as { token: string };
  return { kind: 'ok', token };
}
