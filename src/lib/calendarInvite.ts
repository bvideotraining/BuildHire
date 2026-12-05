export interface InterviewCalendarEventInput {
  id: string;
  candidateName: string;
  jobTitle: string;
  area?: string;
  interviewDate: string; // YYYY-MM-DD
  interviewTime?: string; // HH:mm
  mode?: string;
  notes?: string;
  organizerName?: string;
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function parseDateAndTime(dateStr: string, timeStr?: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} | null {
  const cleanDate = dateStr.trim();
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleanDate);
  if (!dateMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  let hour = 10;
  let minute = 0;
  const cleanTime = (timeStr || '').trim();
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(cleanTime);
  if (timeMatch) {
    const parsedHour = Number(timeMatch[1]);
    const parsedMinute = Number(timeMatch[2]);
    if (parsedHour >= 0 && parsedHour <= 23 && parsedMinute >= 0 && parsedMinute <= 59) {
      hour = parsedHour;
      minute = parsedMinute;
    }
  }

  return { year, month, day, hour, minute };
}

function formatIcsLocalStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `T${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

function formatIcsUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

export function computeInterviewStartEnd(
  interviewDate: string,
  interviewTime?: string,
  durationMinutes = 45
): { start: Date; end: Date } | null {
  const parsed = parseDateAndTime(interviewDate, interviewTime);
  if (!parsed) return null;

  const start = new Date(
    parsed.year,
    parsed.month - 1,
    parsed.day,
    parsed.hour,
    parsed.minute,
    0,
    0
  );
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(start.getTime() + Math.max(15, durationMinutes) * 60 * 1000);
  return { start, end };
}

export function buildInterviewIcsContent(
  input: InterviewCalendarEventInput,
  now = new Date()
): string {
  const window = computeInterviewStartEnd(input.interviewDate, input.interviewTime, 45);
  const start = window?.start ?? new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const end = window?.end ?? new Date(start.getTime() + 45 * 60 * 1000);

  const summary = `BuildHire Interview: ${input.candidateName.trim()} — ${input.jobTitle.trim()}`;
  const location = [input.mode?.trim(), input.area?.trim()].filter(Boolean).join(' · ') || 'BuildHire Interview';
  const descriptionParts = [
    `Candidate: ${input.candidateName.trim()}`,
    `Role: ${input.jobTitle.trim()}`,
    input.organizerName ? `Hiring Team: ${input.organizerName.trim()}` : '',
    input.notes?.trim() ? `Notes: ${input.notes.trim()}` : '',
  ].filter(Boolean);

  const safeUid = `${input.id.replace(/[^a-zA-Z0-9_-]/g, '-') || 'interview'}@buildhire.app`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BuildHire//Interview Monitor//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${safeUid}`,
    `DTSTAMP:${formatIcsUtcStamp(now)}`,
    `DTSTART:${formatIcsLocalStamp(start)}`,
    `DTEND:${formatIcsLocalStamp(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join('\n'))}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function buildGoogleCalendarUrl(input: InterviewCalendarEventInput): string {
  const window = computeInterviewStartEnd(input.interviewDate, input.interviewTime, 45);
  const baseUrl = 'https://calendar.google.com/calendar/render';
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Interview: ${input.candidateName.trim()} (${input.jobTitle.trim()})`,
    location: [input.mode?.trim(), input.area?.trim()].filter(Boolean).join(' · ') || 'BuildHire',
    details: [
      `Candidate: ${input.candidateName.trim()}`,
      `Position: ${input.jobTitle.trim()}`,
      input.notes?.trim() ? `Notes: ${input.notes.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  });

  if (window) {
    params.set('dates', `${formatIcsLocalStamp(window.start)}/${formatIcsLocalStamp(window.end)}`);
  }

  return `${baseUrl}?${params.toString()}`;
}

export function downloadInterviewIcsFile(input: InterviewCalendarEventInput): string {
  const content = buildInterviewIcsContent(input);
  const slugName = `${input.candidateName}-${input.interviewDate || 'schedule'}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const fileName = `buildhire-interview-${slugName || 'invite'}.ics`;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  return fileName;
}
