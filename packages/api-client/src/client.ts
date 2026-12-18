import type {
  AdminStats,
  AdminStudy,
  AdminStudyListQuery,
  AdminUpdateStudyInput,
  AdminUpdateUserInput,
  AdminUser,
  AdminUserListQuery,
  ApplyInput,
  CheckInInput,
  CheckInResult,
  CreateGoalInput,
  CreateInviteInput,
  CreateRecurrenceInput,
  CreateSessionInput,
  CreateStudyInput,
  CursorPage,
  DailyActivity,
  DecideMembershipInput,
  GoalMutationResult,
  GoalSync,
  Invite,
  InvitePreview,
  Me,
  MemberWithStats,
  Membership,
  MyMembership,
  Problem,
  PublicProfile,
  QrToken,
  SessionRoom,
  Study,
  StudyListQuery,
  StudySession,
  StudySummary,
  UpcomingSession,
  UpdateGoalInput,
  UpdateMeInput,
  UpdateSessionInput,
  UpdateStudyInput,
} from '@kkiri/schema';
import { ApiError } from './errors';

export interface ApiClientOptions {
  /** API origin including version prefix, e.g. "https://api.kkiri.dev/v1". */
  baseUrl: string;
  /** Returns an Authorization header value, or undefined to rely on cookies. */
  getAuthHeader?: () => Promise<string | undefined> | string | undefined;
  /** Injected so mobile can pass expo/fetch (supports streaming). */
  fetch?: typeof globalThis.fetch;
  /** "include" for browsers so the session cookie is sent cross-subdomain. */
  credentials?: RequestCredentials;
  /** Extra fetch init merged into every request (e.g. Next.js cache options). */
  init?: RequestInit;
}

type Query = Record<string, string | number | boolean | string[] | undefined | null>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Query;
  body?: unknown;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

function toSearch(query?: Query): string {
  if (!query) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) v.forEach((x) => sp.append(k, x));
    else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

/** Random key for Idempotency-Key headers; works where crypto.randomUUID is missing. */
export function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/** Typed client for the kkiri REST API, shared by web (cookies) and mobile (bearer). */
export function createApiClient(opts: ApiClientOptions) {
  const doFetch = opts.fetch ?? globalThis.fetch.bind(globalThis);

  async function request<T>(path: string, o: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = { accept: 'application/json' };
    const auth = await opts.getAuthHeader?.();
    if (auth) headers.authorization = auth;
    if (o.body !== undefined) headers['content-type'] = 'application/json';
    if (o.idempotencyKey) headers['idempotency-key'] = o.idempotencyKey;

    const res = await doFetch(`${opts.baseUrl}${path}${toSearch(o.query)}`, {
      ...opts.init,
      method: o.method ?? 'GET',
      headers,
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
      credentials: opts.credentials,
      signal: o.signal,
    });

    if (res.status === 204) return undefined as T;
    const text = await res.text();
    const data: unknown = text ? JSON.parse(text) : undefined;
    if (!res.ok) {
      const problem = (data ?? null) as Problem | null;
      throw new ApiError(res.status, problem?.code ?? 'INTERNAL', problem);
    }
    return data as T;
  }

  const enc = encodeURIComponent;

  return {
    request,
    auth: {
      /** Trades a one-time login code (mobile, admin console) and its PKCE verifier for a token. */
      exchange: (code: string, codeVerifier: string) =>
        request<{ token: string }>('/auth/mobile/exchange', {
          method: 'POST',
          body: { code, codeVerifier },
        }),
    },
    me: {
      get: () => request<Me>('/me'),
      update: (body: UpdateMeInput) => request<Me>('/me', { method: 'PATCH', body }),
      memberships: () => request<MyMembership[]>('/me/memberships'),
      upcoming: () => request<UpcomingSession[]>('/me/sessions/upcoming'),
      logout: (all = false) =>
        request<void>('/auth/logout', { method: 'POST', query: { all: all || undefined } }),
    },
    users: {
      profile: (username: string) => request<PublicProfile>(`/users/${enc(username)}`),
      activity: (username: string, year: number) =>
        request<DailyActivity[]>(`/users/${enc(username)}/activity`, { query: { year } }),
    },
    studies: {
      list: (q: Partial<StudyListQuery> = {}, signal?: AbortSignal) =>
        request<CursorPage<StudySummary>>('/studies', { query: q as Query, signal }),
      featured: () => request<StudySummary[]>('/studies/featured'),
      get: (slug: string) => request<Study>(`/studies/${enc(slug)}`),
      create: (body: CreateStudyInput) => request<Study>('/studies', { method: 'POST', body }),
      update: (id: string, body: UpdateStudyInput) =>
        request<Study>(`/studies/${enc(id)}`, { method: 'PATCH', body }),
      apply: (id: string, body: ApplyInput, idempotencyKey = newIdempotencyKey()) =>
        request<Membership>(`/studies/${enc(id)}/applications`, {
          method: 'POST',
          body,
          idempotencyKey,
        }),
      members: (id: string) => request<MemberWithStats[]>(`/studies/${enc(id)}/members`),
      sessions: (id: string, range: { from: string; to: string }) =>
        request<StudySession[]>(`/studies/${enc(id)}/sessions`, { query: range }),
      createSession: (id: string, body: CreateSessionInput) =>
        request<StudySession>(`/studies/${enc(id)}/sessions`, { method: 'POST', body }),
      createRecurrence: (id: string, body: CreateRecurrenceInput) =>
        request<{ id: string; created: number }>(`/studies/${enc(id)}/recurrences`, {
          method: 'POST',
          body,
        }),
    },
    invites: {
      list: (studyId: string) => request<Invite[]>(`/studies/${enc(studyId)}/invites`),
      create: (studyId: string, body: CreateInviteInput) =>
        request<Invite>(`/studies/${enc(studyId)}/invites`, { method: 'POST', body }),
      preview: (code: string) => request<InvitePreview>(`/invites/${enc(code)}`),
      accept: (code: string) =>
        request<MyMembership>(`/invites/${enc(code)}/accept`, { method: 'POST' }),
      revoke: (code: string) => request<void>(`/invites/${enc(code)}`, { method: 'DELETE' }),
    },
    memberships: {
      decide: (id: string, body: DecideMembershipInput) =>
        request<Membership>(`/memberships/${enc(id)}`, { method: 'PATCH', body }),
      remove: (id: string) => request<void>(`/memberships/${enc(id)}`, { method: 'DELETE' }),
    },
    sessions: {
      room: (id: string) => request<SessionRoom>(`/sessions/${enc(id)}`),
      update: (id: string, body: UpdateSessionInput) =>
        request<StudySession>(`/sessions/${enc(id)}`, { method: 'PATCH', body }),
      qrToken: (id: string) => request<QrToken>(`/sessions/${enc(id)}/qr-token`),
      checkIn: (id: string, body: CheckInInput, idempotencyKey = newIdempotencyKey()) =>
        request<CheckInResult>(`/sessions/${enc(id)}/check-ins`, {
          method: 'POST',
          body,
          idempotencyKey,
        }),
      goals: (id: string, sinceVersion?: number) =>
        request<GoalSync>(`/sessions/${enc(id)}/goals`, { query: { sinceVersion } }),
    },
    goals: {
      create: (sessionId: string, body: CreateGoalInput, idempotencyKey = newIdempotencyKey()) =>
        request<GoalMutationResult>(`/sessions/${enc(sessionId)}/goals`, {
          method: 'POST',
          body,
          idempotencyKey,
        }),
      update: (id: string, body: UpdateGoalInput) =>
        request<GoalMutationResult>(`/goals/${enc(id)}`, { method: 'PATCH', body }),
      remove: (id: string) =>
        request<GoalMutationResult>(`/goals/${enc(id)}`, { method: 'DELETE' }),
    },
    /** Admin console only: needs an admin console session (403 otherwise). */
    admin: {
      stats: () => request<AdminStats>('/admin/stats'),
      studies: (q: Partial<AdminStudyListQuery> = {}) =>
        request<CursorPage<AdminStudy>>('/admin/studies', { query: q as Query }),
      updateStudy: (id: string, body: AdminUpdateStudyInput) =>
        request<AdminStudy>(`/admin/studies/${enc(id)}`, { method: 'PATCH', body }),
      users: (q: Partial<AdminUserListQuery> = {}) =>
        request<CursorPage<AdminUser>>('/admin/users', { query: q as Query }),
      updateUser: (id: string, body: AdminUpdateUserInput) =>
        request<AdminUser>(`/admin/users/${enc(id)}`, { method: 'PATCH', body }),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
