const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** "23 December 2026", from a timestamp or a plain YYYY-MM-DD day. */
export const dayText = (when: string) => DAY.format(/^\d{4}-\d\d-\d\d$/.test(when) ? new Date(`${when}T12:00`) : new Date(when));

export const FEET = {
  follow: ['Feet follow hands', 'Feet only on the holds you marked'],
  any: ['Any feet', 'Feet can go anywhere'],
  campus: ['Campus', 'No feet'],
} as const;
