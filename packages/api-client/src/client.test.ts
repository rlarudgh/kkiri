import { describe, expect, it, vi } from 'vitest';
import { createApiClient, newIdempotencyKey } from './client';
import { ApiError, isApiError } from './errors';

function mockFetch(status: number, body?: unknown) {
  return vi.fn<typeof fetch>(
    async () => new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
}

describe('createApiClient', () => {
  it('builds URLs with repeated query params and sends auth', async () => {
    const fetch = mockFetch(200, { items: [], nextCursor: null });
    const api = createApiClient({
      baseUrl: 'https://api.test/v1',
      fetch,
      getAuthHeader: () => 'Bearer t',
    });
    await api.studies.list({ tag: ['react', 'ts'], mode: 'online', cursor: undefined });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://api.test/v1/studies?tag=react&tag=ts&mode=online');
    expect((init?.headers as Record<string, string>).authorization).toBe('Bearer t');
  });

  it('sends JSON bodies, idempotency keys and credentials', async () => {
    const fetch = mockFetch(201, { change: {}, version: 1 });
    const api = createApiClient({ baseUrl: '', fetch, credentials: 'include' });
    await api.goals.create('s1', { content: 'hi' }, 'key-1');
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('/sessions/s1/goals');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"content":"hi"}');
    expect(init?.credentials).toBe('include');
    const headers = init?.headers as Record<string, string>;
    expect(headers['idempotency-key']).toBe('key-1');
    expect(headers['content-type']).toBe('application/json');
  });

  it('returns undefined for 204', async () => {
    const api = createApiClient({ baseUrl: '', fetch: mockFetch(204) });
    await expect(api.memberships.remove('m1')).resolves.toBeUndefined();
  });

  it('throws ApiError with the problem code', async () => {
    const problem = {
      type: 'x',
      title: 'Already',
      status: 409,
      code: 'ALREADY_CHECKED_IN',
      detail: '이미',
    };
    const api = createApiClient({ baseUrl: '', fetch: mockFetch(409, problem) });
    const err = await api.sessions.checkIn('s1', { method: 'button' }).catch((e: unknown) => e);
    expect(isApiError(err, 'ALREADY_CHECKED_IN')).toBe(true);
    expect((err as ApiError).message).toBe('이미');
    expect((err as ApiError).isClientError).toBe(true);
  });

  it('falls back to INTERNAL when the error body is empty', async () => {
    const api = createApiClient({ baseUrl: '', fetch: mockFetch(502) });
    const err = (await api.me.get().catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBe('INTERNAL');
    expect(err.isClientError).toBe(false);
    expect(err.message).toBe('Request failed with 502');
  });

  it('encodes path segments', async () => {
    const fetch = mockFetch(200, {});
    const api = createApiClient({ baseUrl: '', fetch });
    await api.users.profile('a/b');
    expect(fetch.mock.calls[0]![0]).toBe('/users/a%2Fb');
  });
});

describe('newIdempotencyKey', () => {
  it('returns unique values, also without crypto.randomUUID', () => {
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
    const original = globalThis.crypto;
    vi.stubGlobal('crypto', {});
    try {
      expect(newIdempotencyKey()).toMatch(/-/);
    } finally {
      vi.stubGlobal('crypto', original);
    }
  });
});
