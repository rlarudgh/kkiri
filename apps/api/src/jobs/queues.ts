/** BullMQ queue names shared by the API (producer) and the worker (consumer). */
export const QUEUES = {
  revalidate: 'revalidate',
  recurrence: 'recurrence',
  cleanup: 'cleanup',
} as const;

export interface RevalidateJob {
  tags: string[];
}

export interface MaterializeJob {
  recurrenceId?: string;
}
