import { SLOTS, SLOT_MINUTES } from '../config/slots.js';

const IST = 5.5 * 3600e3;
const DAY = 86400e3;

export const istDate = (d = new Date()) => new Date(d.getTime() + IST).toISOString().slice(0, 10);
export const addDays = (date, n) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);

export function session(slot, date, now = new Date()) {
  const startsAt = new Date(Date.parse(date) + slot.hour * 3600e3 - IST);
  const endsAt = new Date(startsAt.getTime() + SLOT_MINUTES * 60e3);
  const status = now < startsAt ? 'upcoming' : now < endsAt ? 'live' : 'ended';
  const h = slot.hour % 12 || 12;
  return { ...slot, date, startsAt, endsAt, status, timeLabel: `${h} ${slot.hour < 12 ? 'AM' : 'PM'}`, isToday: date === istDate(now) };
}

/** Har slot ka abhi chal raha ya agla live. */
export function nextSessions(now = new Date()) {
  const today = istDate(now);
  return SLOTS.map((slot) => {
    const s = session(slot, today, now);
    return s.status === 'ended' ? session(slot, addDays(today, 1), now) : s;
  });
}
