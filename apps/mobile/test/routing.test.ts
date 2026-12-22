import { describe, expect, it } from 'vitest';
import { classify } from '../src/routing';

const origins = { web: 'https://kkiri.dev', api: 'https://api.kkiri.dev/v1' };

describe('classify', () => {
  it('keeps kkiri pages and API responses in the webview', () => {
    expect(classify('https://kkiri.dev/app/studies', origins)).toEqual({ kind: 'web' });
    expect(classify('https://api.kkiri.dev/v1/auth/web-session', origins)).toEqual({
      kind: 'web',
    });
    expect(classify('about:blank', origins)).toEqual({ kind: 'web' });
  });

  it('runs the GitHub login natively and keeps next', () => {
    expect(classify('https://api.kkiri.dev/v1/auth/github?next=%2Fi%2FAb12Cd34', origins)).toEqual({
      kind: 'github-login',
      next: '/i/Ab12Cd34',
    });
    expect(classify('https://api.kkiri.dev/v1/auth/github', origins)).toEqual({
      kind: 'github-login',
      next: '/app',
    });
  });

  it('does not loop on the native flow itself', () => {
    expect(
      classify('https://api.kkiri.dev/v1/auth/github?client=mobile&code_challenge=x', origins),
    ).toEqual({ kind: 'web' });
  });

  it('opens other sites and schemes outside the app', () => {
    expect(classify('https://github.com/rlarudgh', origins)).toEqual({ kind: 'external' });
    expect(classify('https://kkiri.dev.evil.com/app', origins)).toEqual({ kind: 'external' });
    expect(classify('mailto:hi@kkiri.dev', origins)).toEqual({ kind: 'external' });
    expect(classify('not a url', origins)).toEqual({ kind: 'external' });
  });

  it('works with local development origins', () => {
    const local = { web: 'http://localhost:3000', api: 'http://localhost:4000/v1' };
    expect(classify('http://localhost:4000/v1/auth/github?next=%2Fapp', local)).toEqual({
      kind: 'github-login',
      next: '/app',
    });
    expect(classify('http://localhost:3000/login', local)).toEqual({ kind: 'web' });
  });
});

describe('parseUrl', () => {
  it('splits origin, path and decoded query', async () => {
    const { parseUrl } = await import('../src/routing');
    expect(parseUrl('kkiri://auth/callback?code=a%2Bb&error=')).toEqual({
      origin: 'kkiri://auth',
      pathname: '/callback',
      query: { code: 'a+b', error: '' },
    });
    expect(parseUrl('HTTPS://Kkiri.dev')).toEqual({
      origin: 'https://kkiri.dev',
      pathname: '/',
      query: {},
    });
    expect(parseUrl('mailto:x@y.z')).toBeNull();
  });
});
