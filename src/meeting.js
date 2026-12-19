// The weekly team meeting: every Tuesday from 8:45 AM, for about 15 minutes. It alternates:
//   - 'teams': in the office. Everyone in the room gathers around Xin's and Ashley's desks,
//     facing the TV, which shows the Teams call (with whoever is working from home);
//   - 'room351': in another room. Everyone leaves the office, and the TV says
//     "MEETING IN ROOM 351".
// Tuesday 15 December 2026 was a Teams week, so the next one (22 December) is in room 351.
import { state } from './state.js';
import { closedWhy } from './holidays.js';

export const MEETING = { day: 2, start: 8 * 60 + 45, minutes: 15 }; // Tuesday (0 = Sunday), 8:45, 15 minutes
const TEAMS_WEEK = Date.UTC(2026, 11, 15); // a Tuesday with the Teams meeting in the office
const WEEK = 7 * 24 * 60 * 60 * 1000;

/** Which meeting a Tuesday has: 'teams' (in the office) or 'room351'. */
export function meetingKind(date = new Date()) {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()); // calendar days, so clock changes don't matter
  const weeks = Math.round((day - TEAMS_WEEK) / WEEK);
  return ((weeks % 2) + 2) % 2 === 0 ? 'teams' : 'room351';
}

/**
 * The meeting going on right now (in this computer's local time): 'teams', 'room351', or
 * null. Settings → Testing can preview either kind.
 */
export function meetingNow(date = new Date()) {
  const pv = state.settings.previewMeeting;
  if (pv) return pv === 'room351' ? 'room351' : 'teams';
  if (closedWhy(date)) return null; // no meeting on a holiday
  const m = date.getHours() * 60 + date.getMinutes();
  return date.getDay() === MEETING.day && m >= MEETING.start && m < MEETING.start + MEETING.minutes ? meetingKind(date) : null;
}
