/**
 * Where the shell points. Set per EAS build profile (eas.json `env`) or locally in `.env`.
 * Defaults target the local dev servers (iOS simulator; Android uses `adb reverse`).
 */
export const config = {
  web: process.env.EXPO_PUBLIC_WEB_ORIGIN ?? 'http://localhost:3000',
  api: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000/v1',
  callback: 'kkiri://auth/callback',
};
