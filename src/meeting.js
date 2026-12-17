// The weekly team meeting: every Tuesday at 8:50 AM, everyone who is in the office gathers
// around the round table, and the TV shows a video call with whoever is working from home.
import { state } from './state.js';

export const MEETING = { day: 2, start: 8 * 60 + 50, minutes: 30 }; // Tuesday (0 = Sunday), 8:50, 30 minutes

/** Is the team meeting on right now (in this computer's local time)? Settings can preview it for testing. */
export function meetingNow(date = new Date()) {
  if (state.settings.previewMeeting) return true;
  const m = date.getHours() * 60 + date.getMinutes();
  return date.getDay() === MEETING.day && m >= MEETING.start && m < MEETING.start + MEETING.minutes;
}
