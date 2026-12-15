import { addDays, weekdayOf } from '@kkiri/domain';
import type { DailyActivity } from '@kkiri/schema';

const CELL = 11;
const GAP = 3;
const LEVEL_COLORS = [
  'var(--color-grass-0)',
  'var(--color-grass-1)',
  'var(--color-grass-2)',
  'var(--color-grass-3)',
  'var(--color-grass-4)',
];

const level = (count: number) =>
  count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;

/** GitHub-style yearly grid drawn as plain SVG (no chart library). */
export function ContributionHeatmap({
  year,
  activity,
}: {
  year: number;
  activity: DailyActivity[];
}) {
  const counts = new Map(activity.map((a) => [a.date, a.count]));
  const first = `${year}-01-01`;
  const offset = weekdayOf(first);
  const cells: { date: string; x: number; y: number; count: number }[] = [];
  for (let d = first, i = 0; d.startsWith(String(year)); d = addDays(d, 1), i++) {
    const slot = i + offset;
    cells.push({ date: d, x: Math.floor(slot / 7), y: slot % 7, count: counts.get(d) ?? 0 });
  }
  const weeks = (cells.at(-1)?.x ?? 0) + 1;
  const total = activity.reduce((s, a) => s + a.count, 0);
  return (
    <figure className="space-y-2">
      <div className="overflow-x-auto">
        <svg
          width={weeks * (CELL + GAP)}
          height={7 * (CELL + GAP)}
          role="img"
          aria-label={`${year}년 활동 ${total}회`}
        >
          {cells.map((c) => (
            <rect
              key={c.date}
              x={c.x * (CELL + GAP)}
              y={c.y * (CELL + GAP)}
              width={CELL}
              height={CELL}
              rx={2}
              fill={LEVEL_COLORS[level(c.count)]}
            >
              <title>{`${c.date}: ${c.count}회`}</title>
            </rect>
          ))}
        </svg>
      </div>
      <figcaption className="text-xs text-muted">
        {year}년 활동 {total}회
      </figcaption>
    </figure>
  );
}
