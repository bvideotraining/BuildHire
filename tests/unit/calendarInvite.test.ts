import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleCalendarUrl,
  buildInterviewIcsContent,
  computeInterviewStartEnd,
} from '../../src/lib/calendarInvite';

describe('Interview Calendar Invite Generator (.ics & Google Calendar)', () => {
  it('computes a 45-minute interview window from YYYY-MM-DD and HH:mm', () => {
    const window = computeInterviewStartEnd('2026-06-15', '14:30', 45);
    assert.ok(window);
    assert.equal(window.end.getTime() - window.start.getTime(), 45 * 60 * 1000);
    assert.equal(computeInterviewStartEnd('invalid-date', '10:00'), null);
  });

  it('builds valid RFC 5545 CRLF VCALENDAR/VEVENT content with escaped special characters', () => {
    const fixedNow = new Date(Date.UTC(2026, 5, 1, 9, 0, 0));
    const ics = buildInterviewIcsContent(
      {
        id: 'mon_test_01',
        candidateName: 'Karim, Mostafa',
        jobTitle: 'BIM Manager; Revit & P6',
        area: 'New Administrative Capital, Cairo',
        interviewDate: '2026-06-20',
        interviewTime: '11:15',
        mode: 'Online',
        notes: 'Bring portfolio\nReview clash detection workflow',
        organizerName: 'MECG Engineering',
      },
      fixedNow
    );

    assert.ok(ics.includes('\r\n'));
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
    assert.ok(ics.includes('BEGIN:VEVENT\r\n'));
    assert.ok(ics.includes('UID:mon_test_01@buildhire.app\r\n'));
    assert.ok(ics.includes('DTSTAMP:20260601T090000Z\r\n'));
    assert.ok(ics.includes('DTSTART:20260620T111500\r\n'));
    assert.ok(ics.includes('DTEND:20260620T120000\r\n'));
    assert.ok(ics.includes('SUMMARY:BuildHire Interview: Karim\\, Mostafa — BIM Manager\\; Revit & P6'));
    assert.ok(ics.includes('DESCRIPTION:Candidate: Karim\\, Mostafa\\nRole: BIM Manager\\; Revit & P6\\nHiring Team: MECG Engineering\\nNotes: Bring portfolio\\nReview clash detection workflow'));
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  });

  it('builds a properly encoded Google Calendar event URL', () => {
    const url = buildGoogleCalendarUrl({
      id: 'mon_test_02',
      candidateName: 'Nour El-Din',
      jobTitle: 'HSE Site Officer',
      area: 'Alexandria',
      interviewDate: '2026-07-05',
      interviewTime: '09:00',
      mode: 'Office',
    });

    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://calendar.google.com');
    assert.equal(parsed.searchParams.get('action'), 'TEMPLATE');
    assert.equal(parsed.searchParams.get('dates'), '20260705T090000/20260705T094500');
    assert.ok(parsed.searchParams.get('text')?.includes('Nour El-Din'));
    assert.ok(parsed.searchParams.get('location')?.includes('Office'));
  });
});
