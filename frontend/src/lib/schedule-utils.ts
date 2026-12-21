import { DAYS_OF_WEEK, type Period, type ProposedScheduleItem, type ScheduleEntry } from '@/types/api';

export interface SubjectColorStyle {
  badgeBg: string;
  cardBorder: string;
  cardBg: string;
  accentHex: string;
}

const SUBJECT_PALETTE: SubjectColorStyle[] = [
  {
    badgeBg: 'bg-blue-600/10 text-blue-800 dark:bg-blue-500/20 dark:text-blue-200',
    cardBorder: 'border-l-4 border-l-blue-600 border-blue-200/80 dark:border-blue-800/70',
    cardBg: 'bg-blue-50/75 dark:bg-blue-950/35',
    accentHex: '#1d4ed8',
  },
  {
    badgeBg: 'bg-emerald-600/10 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
    cardBorder: 'border-l-4 border-l-emerald-600 border-emerald-200/80 dark:border-emerald-800/70',
    cardBg: 'bg-emerald-50/75 dark:bg-emerald-950/35',
    accentHex: '#047857',
  },
  {
    badgeBg: 'bg-amber-600/10 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200',
    cardBorder: 'border-l-4 border-l-amber-600 border-amber-200/80 dark:border-amber-800/70',
    cardBg: 'bg-amber-50/75 dark:bg-amber-950/35',
    accentHex: '#b45309',
  },
  {
    badgeBg: 'bg-violet-600/10 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200',
    cardBorder: 'border-l-4 border-l-violet-600 border-violet-200/80 dark:border-violet-800/70',
    cardBg: 'bg-violet-50/75 dark:bg-violet-950/35',
    accentHex: '#6d28d9',
  },
  {
    badgeBg: 'bg-cyan-600/10 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-200',
    cardBorder: 'border-l-4 border-l-cyan-600 border-cyan-200/80 dark:border-cyan-800/70',
    cardBg: 'bg-cyan-50/75 dark:bg-cyan-950/35',
    accentHex: '#0e7490',
  },
  {
    badgeBg: 'bg-rose-600/10 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
    cardBorder: 'border-l-4 border-l-rose-600 border-rose-200/80 dark:border-rose-800/70',
    cardBg: 'bg-rose-50/75 dark:bg-rose-950/35',
    accentHex: '#be123c',
  },
];

export function getSubjectColor(key: string | number | null | undefined): SubjectColorStyle {
  const str = String(key ?? '0');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_PALETTE[hash % SUBJECT_PALETTE.length];
}

export interface TimeSlotRow {
  key: string;
  start_time: string;
  end_time: string;
  label: string;
}

export interface TimetableMatrix {
  timeRows: TimeSlotRow[];
  dayIndices: number[];
  cells: Record<string, Record<number, ScheduleEntry[]>>;
}

export function buildTimetableMatrix(
  lessons: ScheduleEntry[],
  periods: Period[],
  regimeFilter?: string
): TimetableMatrix {
  const timeMap = new Map<string, TimeSlotRow>();
  const daySet = new Set<number>();

  const filteredPeriods = periods.filter((p) => {
    if (regimeFilter && regimeFilter !== '__all__') {
      return p.regime === regimeFilter;
    }
    return true;
  });

  const periodSource = filteredPeriods.length > 0 ? filteredPeriods : periods;
  for (const p of periodSource) {
    const start = p.start_time.slice(0, 5);
    const end = p.end_time.slice(0, 5);
    const key = `${start}|${end}`;
    if (!timeMap.has(key)) {
      timeMap.set(key, {
        key,
        start_time: start,
        end_time: end,
        label: `${start} - ${end}`,
      });
    }
    daySet.add(p.day_of_week);
  }

  for (const lesson of lessons) {
    if (lesson.start_time && lesson.end_time) {
      const start = lesson.start_time.slice(0, 5);
      const end = lesson.end_time.slice(0, 5);
      const key = `${start}|${end}`;
      if (!timeMap.has(key)) {
        timeMap.set(key, {
          key,
          start_time: start,
          end_time: end,
          label: `${start} - ${end}`,
        });
      }
    }
    if (typeof lesson.day_of_week === 'number') {
      daySet.add(lesson.day_of_week);
    }
  }

  if (daySet.size === 0) {
    [0, 1, 2, 3, 4].forEach((d) => daySet.add(d));
  }

  const timeRows = Array.from(timeMap.values()).sort((a, b) =>
    a.start_time.localeCompare(b.start_time) || a.end_time.localeCompare(b.end_time)
  );
  const dayIndices = Array.from(daySet.values()).sort((a, b) => a - b);

  const cells: Record<string, Record<number, ScheduleEntry[]>> = {};
  for (const lesson of lessons) {
    if (!lesson.start_time || !lesson.end_time || typeof lesson.day_of_week !== 'number') {
      continue;
    }
    const key = `${lesson.start_time.slice(0, 5)}|${lesson.end_time.slice(0, 5)}`;
    if (!cells[key]) cells[key] = {};
    if (!cells[key][lesson.day_of_week]) cells[key][lesson.day_of_week] = [];
    cells[key][lesson.day_of_week].push(lesson);
  }

  return { timeRows, dayIndices, cells };
}

export function previewItemsToScheduleEntries(
  items: ProposedScheduleItem[],
  semesterId: number
): ScheduleEntry[] {
  return items.map((item, idx) => ({
    id: -(idx + 1),
    semester_id: semesterId,
    assignment_id: item.assignment_id,
    academic_class_id: item.academic_class_id,
    teacher_id: item.teacher_id,
    room_id: item.room_id,
    period_id: item.period_id,
    course_id: item.course_id,
    course_code: item.course_code ?? null,
    subject_code: item.subject_code,
    subject_name: item.subject_name,
    teacher_name: item.teacher_name,
    class_code: item.class_code,
    room_code: item.room_code,
    day_of_week: item.day_of_week,
    start_time: item.start_time,
    end_time: item.end_time,
    regime: item.regime,
    is_published: false,
    is_preview: true,
  }));
}

/**
 * Mapeia aulas para eventos FullCalendar ancorados numa semana de referência (Segunda = 2026-03-02).
 */
const REFERENCE_MONDAY_ISO_DAY = 2; // 2026-03-02 is Monday

export function toFullCalendarEvents(lessons: ScheduleEntry[]) {
  return lessons
    .filter((l) => typeof l.day_of_week === 'number' && l.start_time && l.end_time)
    .map((l) => {
      const dayOffset = l.day_of_week ?? 0;
      const dayNum = String(REFERENCE_MONDAY_ISO_DAY + dayOffset).padStart(2, '0');
      const color = getSubjectColor(l.subject_code ?? l.subject_name ?? l.assignment_id);

      return {
        id: String(l.id),
        title: `${l.subject_name ?? 'Disciplina'} · ${l.class_code ?? ''}`,
        start: `2026-03-${dayNum}T${l.start_time?.slice(0, 5)}:00`,
        end: `2026-03-${dayNum}T${l.end_time?.slice(0, 5)}:00`,
        backgroundColor: l.is_preview ? '#0f766e' : color.accentHex,
        borderColor: l.is_preview ? '#115e59' : color.accentHex,
        textColor: '#ffffff',
        editable: !l.is_preview,
        extendedProps: {
          lesson: l,
        },
      };
    });
}

export function getDayLabel(dayIndex: number | undefined | null): string {
  if (typeof dayIndex !== 'number') return '-';
  return DAYS_OF_WEEK[dayIndex] ?? `Dia ${dayIndex}`;
}
