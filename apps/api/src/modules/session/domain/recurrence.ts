import { addDays, expandRecurrence, toLocalDate } from '@kkiri/domain';

/** How far ahead concrete sessions exist. */
export const MATERIALIZE_DAYS = 56;

export interface RecurrenceProps {
  id: string;
  studyId: string;
  weekdays: number[];
  /** "HH:mm" in the study's timezone. */
  startTime: string;
  durationMin: number;
  /** Local dates "YYYY-MM-DD". */
  startsOn: string;
  until: string | null;
}

export type RecurrenceDraft = Omit<RecurrenceProps, 'id'>;

/** Weekly rule that is turned into concrete sessions. */
export class Recurrence {
  private constructor(private readonly props: RecurrenceProps) {}

  static restore(props: RecurrenceProps): Recurrence {
    return new Recurrence({ ...props, weekdays: [...props.weekdays] });
  }

  /** Normalizes weekdays (unique, sorted) for a new rule. */
  static draft(input: RecurrenceDraft): RecurrenceDraft {
    return { ...input, weekdays: [...new Set(input.weekdays)].sort((a, b) => a - b) };
  }

  get id() {
    return this.props.id;
  }
  get studyId() {
    return this.props.studyId;
  }

  /** Future occurrences within the materialization window, in UTC. */
  upcoming(timezone: string, now: Date): { startsAt: Date; endsAt: Date }[] {
    const today = toLocalDate(now, timezone);
    return expandRecurrence(
      {
        weekdays: this.props.weekdays,
        startTime: this.props.startTime,
        durationMin: this.props.durationMin,
        startsOn: this.props.startsOn,
        until: this.props.until,
      },
      timezone,
      today,
      addDays(today, MATERIALIZE_DAYS),
    ).filter((o) => o.startsAt > now);
  }
}
