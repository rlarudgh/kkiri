import { z } from 'zod';
import { CursorQuery, Id, IsoDateTime } from './common';
import { Timezone } from './user';

export const StudyMode = z.enum(['online', 'offline', 'hybrid']);
export type StudyMode = z.infer<typeof StudyMode>;

export const StudyStatus = z.enum(['recruiting', 'active', 'archived']);
export type StudyStatus = z.infer<typeof StudyStatus>;

/** Lowercased, trimmed tag: letters, digits, "-", "+", "#", "." (e.g. "c++", "next.js"). */
export const Tag = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[\p{L}\p{N}+#.-]{1,24}$/u, 'Invalid tag');

export const Slug = z
  .string()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/, 'Use 3-60 lowercase letters, digits and dashes');

export const Study = z.object({
  id: Id,
  slug: z.string(),
  title: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  mode: StudyMode,
  region: z.string().nullable(),
  capacity: z.number().int(),
  status: StudyStatus,
  timezone: z.string(),
  memberCount: z.number().int(),
  owner: z.object({ username: z.string(), avatarUrl: z.string().nullable() }),
  nextSessionAt: IsoDateTime.nullable(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type Study = z.infer<typeof Study>;

export const StudySummary = Study.pick({
  id: true,
  slug: true,
  title: true,
  tags: true,
  mode: true,
  region: true,
  capacity: true,
  status: true,
  memberCount: true,
  nextSessionAt: true,
  createdAt: true,
});
export type StudySummary = z.infer<typeof StudySummary>;

const StudyFields = z.object({
  slug: Slug,
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().min(10).max(5000),
  tags: z.array(Tag).max(10).default([]),
  mode: StudyMode,
  region: z.string().trim().min(1).max(40).nullable().default(null),
  capacity: z.number().int().min(2).max(50),
  timezone: Timezone.default('Asia/Seoul'),
});

const regionRequiredOffline = (v: { mode?: StudyMode; region?: string | null }) =>
  v.mode === undefined || v.mode === 'online' || !!v.region;

export const CreateStudyInput = StudyFields.strict().refine(regionRequiredOffline, {
  message: 'Region is required for offline or hybrid studies',
  path: ['region'],
});
export type CreateStudyInput = z.infer<typeof CreateStudyInput>;

export const UpdateStudyInput = StudyFields.partial()
  .extend({ status: StudyStatus.optional() })
  .strict()
  .refine(regionRequiredOffline, {
    message: 'Region is required for offline or hybrid studies',
    path: ['region'],
  });
export type UpdateStudyInput = z.infer<typeof UpdateStudyInput>;

const toArray = (v: unknown) => (v === undefined ? undefined : Array.isArray(v) ? v : [v]);

export const StudyListQuery = CursorQuery.extend({
  tag: z.preprocess(toArray, z.array(Tag).max(5)).optional(),
  region: z.string().trim().max(40).optional(),
  mode: StudyMode.optional(),
  q: z.string().trim().max(60).optional(),
});
export type StudyListQuery = z.infer<typeof StudyListQuery>;
