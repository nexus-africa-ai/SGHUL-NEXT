import FullCalendar, { type EventClickInfo, type EventDropInfo } from '@fullcalendar/react';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import classicTheme from '@fullcalendar/react/themes/classic';
import ptLocale from '@fullcalendar/react/locales/pt';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import '@fullcalendar/react/themes/classic/palette.css';
import { useMemo } from 'react';
import { toFullCalendarEvents } from '@/lib/schedule-utils';
import type { ScheduleEntry } from '@/types/api';

interface FullCalendarTimeGridProps {
  lessons: ScheduleEntry[];
  editable: boolean;
  onSelectLesson: (lesson: ScheduleEntry) => void;
  onDropLesson?: (lesson: ScheduleEntry, targetDay: number, targetTime: string) => void;
}

export default function FullCalendarTimeGrid({
  lessons,
  editable,
  onSelectLesson,
  onDropLesson,
}: FullCalendarTimeGridProps) {
  const events = useMemo(() => toFullCalendarEvents(lessons), [lessons]);

  const handleEventClick = (info: EventClickInfo) => {
    const lesson = info.event.extendedProps?.lesson as ScheduleEntry | undefined;
    if (lesson) {
      onSelectLesson(lesson);
    }
  };

  const handleEventDrop = (info: EventDropInfo) => {
    const lesson = info.event.extendedProps?.lesson as ScheduleEntry | undefined;
    const start = info.event.start;
    if (!lesson || !start || !onDropLesson) {
      info.revert();
      return;
    }

    // 2026-03-02 (Segunda) => getDay() === 1 -> day_of_week = 0 ... Sábado (getDay() === 6) -> 5
    const jsDay = start.getDay();
    const mappedDay = jsDay === 0 ? 6 : jsDay - 1;
    if (mappedDay < 0 || mappedDay > 5) {
      info.revert();
      return;
    }

    const hh = String(start.getHours()).padStart(2, '0');
    const mm = String(start.getMinutes()).padStart(2, '0');
    onDropLesson(lesson, mappedDay, `${hh}:${mm}`);
    info.revert();
  };

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card p-3">
      <div className="min-w-[740px]">
        <FullCalendar
          plugins={[timeGridPlugin, interactionPlugin, classicTheme]}
          locale={ptLocale}
          initialView="timeGridWeek"
          initialDate="2026-03-02"
          headerToolbar={false}
          firstDay={1}
          hiddenDays={[0]}
          allDaySlot={false}
          slotMinTime="07:00:00"
          slotMaxTime="22:30:00"
          slotDuration="00:30:00"
          height="auto"
          editable={editable}
          eventDurationEditable={false}
          events={events}
          eventClick={handleEventClick}
          eventDrop={handleEventDrop}
          dayHeaderFormat={{ weekday: 'long' }}
          eventContent={(arg) => {
            const lesson = arg.event.extendedProps?.lesson as ScheduleEntry | undefined;
            if (!lesson) return arg.event.title;
            return (
              <div className="flex h-full flex-col justify-between overflow-hidden px-1 py-0.5 text-[11px] leading-tight">
                <div className="font-semibold truncate">{lesson.subject_name}</div>
                <div className="truncate opacity-90">
                  {lesson.class_code} · Sala {lesson.room_code}
                </div>
                <div className="truncate opacity-85">{lesson.teacher_name}</div>
              </div>
            );
          }}
        />
      </div>
    </div>
  );
}
