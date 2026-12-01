'use client';

import { useId, useState } from 'react';
import {
  WEEK,
  DAY_NAMES,
  SLOT_CHOICES,
  NOTICE_CHOICES,
  TIME_ZONES,
  MAX_AWAY_RANGES,
  clockText,
  parseClock,
  formatSlot,
  formatDayYear,
  isISODate,
  localParts,
  normalizeAvailability,
} from '../../lib/availability';

// Half-hour choices from 6:00 AM to 11:00 PM.
const FIRST_CHOICE = 6 * 60;
const LAST_CHOICE = 23 * 60;
const TIME_CHOICES = [];
for (let m = FIRST_CHOICE; m <= LAST_CHOICE; m += 30) TIME_CHOICES.push(m);

// The choices, plus the time already stored if it is not on the half-hour grid
// (it cannot be set from here, but the form should still show what is saved).
function choicesWith(list, current) {
  if (current === null || list.includes(current)) return list;
  return [...list, current].sort((a, b) => a - b);
}

// The form for choosing when directors can ask to speak with you. It holds no
// state of its own about the hours: the page passes them in and gets the whole
// updated set back through onChange, so the page decides when to save.
//
//   value     the hours, as normalizeAvailability returns them
//   onChange  called with the updated, cleaned set
//   disabled  true while a save is running
export default function AvailabilityEditor({ value, onChange, disabled = false }) {
  const ids = useId();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const today = localParts(new Date(), value.timezone).dateISO;

  function update(changes) {
    onChange(normalizeAvailability({ ...value, ...changes }));
  }

  function setDay(day, windows) {
    update({ weekly: { ...value.weekly, [day]: windows } });
  }

  function toggleDay(day) {
    setDay(day, value.weekly[day].length > 0 ? [] : [{ start: '09:00', end: '17:00' }]);
  }

  function changeStart(day, startText) {
    const start = parseClock(startText);
    const current = value.weekly[day][0];
    const end = parseClock(current.end);
    // Moving the start too close to the finish drags the finish along to an
    // hour after it, so a day can never be left with hours that fit no call.
    const need = Math.max(value.slotMinutes, 30);
    const nextEnd = end - start >= need ? current.end : clockText(Math.min(start + Math.max(60, need), LAST_CHOICE));
    setDay(day, [{ start: startText, end: nextEnd }]);
  }

  function changeEnd(day, endText) {
    setDay(day, [{ start: value.weekly[day][0].start, end: endText }]);
  }

  const canAddAway = isISODate(from) && isISODate(to) && to >= from && value.away.length < MAX_AWAY_RANGES;

  function addAway() {
    if (!canAddAway) return;
    update({ away: [...value.away, { from, to }] });
    setFrom('');
    setTo('');
  }

  function removeAway(index) {
    update({ away: value.away.filter((_, i) => i !== index) });
  }

  return (
    <div className="ar-avail">
      <fieldset className="ar-avail-week" disabled={disabled}>
        <legend className="ar-label">Weekly hours</legend>
        {WEEK.map((day) => {
          const block = value.weekly[day][0];
          const start = block ? parseClock(block.start) : null;
          const end = block ? parseClock(block.end) : null;
          return (
            <div key={day} className="ar-avail-row">
              <label className="ar-avail-day">
                <input type="checkbox" checked={Boolean(block)} onChange={() => toggleDay(day)} />
                <span>{DAY_NAMES[day]}</span>
              </label>
              {block ? (
                <div className="ar-avail-times">
                  <select
                    className="ar-select"
                    aria-label={`${DAY_NAMES[day]} start time`}
                    value={block.start}
                    onChange={(e) => changeStart(day, e.target.value)}
                  >
                    {choicesWith(TIME_CHOICES.slice(0, -1), start).map((m) => (
                      <option key={m} value={clockText(m)}>{formatSlot(m)}</option>
                    ))}
                  </select>
                  <span aria-hidden="true">to</span>
                  <select
                    className="ar-select"
                    aria-label={`${DAY_NAMES[day]} finish time`}
                    value={block.end}
                    onChange={(e) => changeEnd(day, e.target.value)}
                  >
                    {choicesWith(TIME_CHOICES.filter((m) => m > start), end).map((m) => (
                      <option key={m} value={clockText(m)}>{formatSlot(m)}</option>
                    ))}
                  </select>
                </div>
              ) : (
                <span className="ar-avail-off">Not available</span>
              )}
            </div>
          );
        })}
      </fieldset>

      <div className="ar-avail-settings">
        <div>
          <label className="ar-label" htmlFor={`${ids}-length`}>Length of a first call</label>
          <select
            id={`${ids}-length`}
            className="ar-select"
            value={value.slotMinutes}
            disabled={disabled}
            onChange={(e) => update({ slotMinutes: Number(e.target.value) })}
          >
            {SLOT_CHOICES.map((m) => <option key={m} value={m}>{m} minutes</option>)}
          </select>
          <p className="ar-avail-hint">Also the gap between the start times directors can pick.</p>
        </div>
        <div>
          <label className="ar-label" htmlFor={`${ids}-notice`}>Soonest a director can ask for</label>
          <select
            id={`${ids}-notice`}
            className="ar-select"
            value={value.noticeHours}
            disabled={disabled}
            onChange={(e) => update({ noticeHours: Number(e.target.value) })}
          >
            {NOTICE_CHOICES.map((c) => <option key={c.hours} value={c.hours}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label className="ar-label" htmlFor={`${ids}-zone`}>Your time zone</label>
          <select
            id={`${ids}-zone`}
            className="ar-select"
            value={value.timezone}
            disabled={disabled}
            onChange={(e) => update({ timezone: e.target.value })}
          >
            {TIME_ZONES.map((z) => <option key={z.value} value={z.value}>{z.label}</option>)}
          </select>
        </div>
      </div>

      <fieldset className="ar-avail-away" disabled={disabled}>
        <legend className="ar-label">Time away</legend>
        <p className="ar-avail-hint" style={{ marginTop: 0 }}>
          Directors cannot ask for a time on these dates. Add holidays and leave.
        </p>
        {value.away.length > 0 && (
          <ul className="ar-avail-away-list">
            {value.away.map((range, i) => (
              <li key={`${range.from}-${range.to}`} className="ar-avail-away-item">
                <span>
                  {range.from === range.to
                    ? formatDayYear(range.from)
                    : `${formatDayYear(range.from)} to ${formatDayYear(range.to)}`}
                </span>
                <button
                  type="button"
                  className="ar-btn-ghost"
                  style={{ width: 'auto', padding: '0.25rem 0.7rem', fontSize: 'var(--text-sm)' }}
                  onClick={() => removeAway(i)}
                  aria-label={`Remove time away from ${formatDayYear(range.from)}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="ar-avail-away-form">
          <label>
            From
            <input
              type="date"
              className="ar-input"
              value={from}
              min={today}
              onChange={(e) => {
                setFrom(e.target.value);
                // The last day cannot be before the first, so keep it in step.
                if (to && e.target.value && to < e.target.value) setTo(e.target.value);
              }}
            />
          </label>
          <label>
            To
            <input
              type="date"
              className="ar-input"
              value={to}
              min={from || today}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button type="button" className="ar-btn-ghost" style={{ width: 'auto' }} disabled={!canAddAway} onClick={addAway}>
            Add
          </button>
        </div>
        {value.away.length >= MAX_AWAY_RANGES && (
          <p className="ar-avail-hint">That is the most time away we can keep. Remove one that has passed to add another.</p>
        )}
      </fieldset>
    </div>
  );
}
