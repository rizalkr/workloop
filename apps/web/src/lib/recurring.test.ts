import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addLocalDays,
  computeNextRunAt,
  formatLocalDateKey,
  getZonedParts,
  renderRecurringTemplate,
  zonedDateTimeToUtc,
} from './recurring.ts';

test('getZonedParts and formatLocalDateKey convert UTC timestamps to Asia/Jakarta local parts', () => {
  const eveningUtc = new Date('2026-03-10T18:30:00.000Z');
  assert.deepEqual(getZonedParts(eveningUtc, 'Asia/Jakarta'), {
    year: 2026,
    month: 3,
    day: 11,
    hour: 1,
    minute: 30,
    second: 0,
    weekday: 3,
  });
  assert.equal(formatLocalDateKey(eveningUtc, 'Asia/Jakarta'), '2026-03-11');

  // Midnight in Asia/Jakarta (17:00 UTC) must normalize hour to 0 rather than 24.
  const midnightJakarta = new Date('2026-03-10T17:00:00.000Z');
  assert.equal(getZonedParts(midnightJakarta, 'Asia/Jakarta').hour, 0);
  assert.equal(formatLocalDateKey(midnightJakarta, 'Asia/Jakarta'), '2026-03-11');
});

test('zonedDateTimeToUtc converts local date-time to UTC across timezones', () => {
  assert.equal(
    zonedDateTimeToUtc(
      { year: 2026, month: 3, day: 11, hour: 9, minute: 0, second: 0 },
      'Asia/Jakarta',
    ).toISOString(),
    '2026-03-11T02:00:00.000Z',
  );
  assert.equal(
    zonedDateTimeToUtc(
      { year: 2026, month: 3, day: 11, hour: 9, minute: 0, second: 0 },
      'UTC',
    ).toISOString(),
    '2026-03-11T09:00:00.000Z',
  );
});

test('addLocalDays handles month-end and leap-year boundaries', () => {
  assert.deepEqual(addLocalDays({ year: 2026, month: 1, day: 31 }, 1), {
    year: 2026,
    month: 2,
    day: 1,
  });
  assert.deepEqual(addLocalDays({ year: 2026, month: 2, day: 28 }, 1), {
    year: 2026,
    month: 3,
    day: 1,
  });
  assert.deepEqual(addLocalDays({ year: 2024, month: 2, day: 28 }, 1), {
    year: 2024,
    month: 2,
    day: 29,
  });
});

test('renderRecurringTemplate replaces all date and month placeholders in target timezone', () => {
  // 2026-03-31 18:00Z is 2026-04-01 01:00 in Asia/Jakarta.
  const boundaryDate = new Date('2026-03-31T18:00:00.000Z');
  const rendered = renderRecurringTemplate(
    'Report {{month}} - {{date}} (copy {{date}})',
    boundaryDate,
    'Asia/Jakarta',
  );
  assert.equal(rendered, 'Report 2026-04 - 2026-04-01 (copy 2026-04-01)');
});

test('computeNextRunAt handles daily cadence before and after slot time', () => {
  const rule = {
    cadence: 'daily' as const,
    intervalValue: 1,
    timeOfDay: '09:00',
    timezone: 'Asia/Jakarta',
  };

  // 07:30 WIB -> same day 09:00 WIB
  assert.equal(
    computeNextRunAt(rule, new Date('2026-03-11T00:30:00.000Z')).toISOString(),
    '2026-03-11T02:00:00.000Z',
  );

  // Exactly 09:00 WIB -> next day 09:00 WIB
  assert.equal(
    computeNextRunAt(rule, new Date('2026-03-11T02:00:00.000Z')).toISOString(),
    '2026-03-12T02:00:00.000Z',
  );

  // Interval 3 days after 09:00 WIB -> +3 days
  assert.equal(
    computeNextRunAt({ ...rule, intervalValue: 3 }, new Date('2026-03-11T02:00:00.000Z')).toISOString(),
    '2026-03-14T02:00:00.000Z',
  );
});

test('computeNextRunAt handles weekly cadence across weekdays, multi-week intervals, and fallback', () => {
  // 2026-03-11 is Wednesday (weekday 3), 09:00 WIB = 02:00Z
  const wedAtNine = new Date('2026-03-11T02:00:00.000Z');

  // Later weekday in same week (Fri = 5)
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'weekly',
        intervalValue: 1,
        daysOfWeek: [3, 5],
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      wedAtNine,
    ).toISOString(),
    '2026-03-13T02:00:00.000Z',
  );

  // Wraps to next week Monday (1)
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'weekly',
        intervalValue: 1,
        daysOfWeek: [1, 3],
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      wedAtNine,
    ).toISOString(),
    '2026-03-16T02:00:00.000Z',
  );

  // Skips intervening week when intervalValue is 2
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'weekly',
        intervalValue: 2,
        daysOfWeek: [1, 3],
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      wedAtNine,
    ).toISOString(),
    '2026-03-23T02:00:00.000Z',
  );

  // Handles unsorted/duplicate daysOfWeek
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'weekly',
        intervalValue: 1,
        daysOfWeek: [5, 1, 5],
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      wedAtNine,
    ).toISOString(),
    '2026-03-13T02:00:00.000Z',
  );

  // Empty or null daysOfWeek falls back to current local weekday
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'weekly',
        intervalValue: 1,
        daysOfWeek: [],
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      wedAtNine,
    ).toISOString(),
    '2026-03-18T02:00:00.000Z',
  );
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'weekly',
        intervalValue: 1,
        daysOfWeek: null,
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      wedAtNine,
    ).toISOString(),
    '2026-03-18T02:00:00.000Z',
  );
});

test('computeNextRunAt handles monthly cadence, year rollover, and end-of-month clamping', () => {
  // Current month slot still in future
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'monthly',
        intervalValue: 1,
        dayOfMonth: 15,
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      new Date('2026-03-10T00:00:00.000Z'),
    ).toISOString(),
    '2026-03-15T02:00:00.000Z',
  );

  // Rolls across year boundary with intervalValue: 2 (Nov -> Jan)
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'monthly',
        intervalValue: 2,
        dayOfMonth: 20,
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      new Date('2026-11-20T03:00:00.000Z'),
    ).toISOString(),
    '2027-01-20T02:00:00.000Z',
  );

  // Clamps dayOfMonth=31 to 28 (non-leap Feb), 29 (leap Feb), and 30 (Apr)
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'monthly',
        intervalValue: 1,
        dayOfMonth: 31,
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      new Date('2026-02-01T00:00:00.000Z'),
    ).toISOString(),
    '2026-02-28T02:00:00.000Z',
  );
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'monthly',
        intervalValue: 1,
        dayOfMonth: 31,
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      new Date('2024-02-01T00:00:00.000Z'),
    ).toISOString(),
    '2024-02-29T02:00:00.000Z',
  );
  assert.equal(
    computeNextRunAt(
      {
        cadence: 'monthly',
        intervalValue: 1,
        dayOfMonth: 31,
        timeOfDay: '09:00',
        timezone: 'Asia/Jakarta',
      },
      new Date('2026-04-01T00:00:00.000Z'),
    ).toISOString(),
    '2026-04-30T02:00:00.000Z',
  );
});
