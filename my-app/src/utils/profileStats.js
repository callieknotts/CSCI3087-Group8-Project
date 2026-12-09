// The numbers behind the study stats on the profile page. Everything here is a plain function
// of data the page has already loaded, so it can be tested without a server.
import { countCards } from './reviewSchedule';

// A card counts as mature once it isn't due again for 21+ days (the usual spaced repetition
// cut-off); under a day it is still being learned; in between it is young.
export const MATURE_DAYS = 21;

// The four stages a card goes through, in order. Shown as one stacked bar.
export const PROGRESS_STAGES = [
  { key: 'new', label: 'New', hint: 'never reviewed' },
  { key: 'learning', label: 'Learning', hint: 'pressed Again recently' },
  { key: 'young', label: 'Young', hint: `back within ${MATURE_DAYS} days` },
  { key: 'mature', label: 'Mature', hint: `${MATURE_DAYS}+ days between reviews` },
];

function stageOf(state) {
  if (!state) return 'new';
  if (state.interval_days < 1) return 'learning';
  return state.interval_days < MATURE_DAYS ? 'young' : 'mature';
}

// decks: [{ id, deckname, subdecks: [...], cards: [...] }] (every card of the deck, subdecks too)
// states: Map card id -> review state. starredIds: Set of card ids.
export function libraryStats(decks, states, starredIds, biggestCount = 5) {
  const allCards = decks.flatMap((deck) => deck.cards);
  const progress = { new: 0, learning: 0, young: 0, mature: 0 };
  for (const card of allCards) progress[stageOf(states.get(card.id))] += 1;

  return {
    decks: decks.length,
    subdecks: decks.reduce((sum, deck) => sum + deck.subdecks.length, 0),
    cards: allCards.length,
    starred: allCards.filter((card) => starredIds.has(card.id)).length,
    dueNow: countCards(allCards, states),
    progress,
    biggest: decks
      .map((deck) => ({ id: deck.id, name: deck.deckname, cards: deck.cards.length }))
      .filter((deck) => deck.cards > 0)
      .sort((a, b) => b.cards - a.cards || a.name.localeCompare(b.name))
      .slice(0, biggestCount),
  };
}

// '2026-12-09' plus n days (n can be negative). Works on calendar dates, so no time zone or
// daylight saving surprises.
export function addDays(isoDate, n) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + n));
  return date.toISOString().slice(0, 10);
}

// summary: { today, days: [{ date, reviews, again }] } from the backend
export function historyStats({ today, days }) {
  const byDate = new Map(days.map((day) => [day.date, day]));
  const studied = (date) => (byDate.get(date)?.reviews ?? 0) > 0;

  // current streak: days in a row up to today. Not having studied yet today doesn't break it,
  // so it counts back from yesterday in that case.
  let current = 0;
  let cursor = studied(today) ? today : addDays(today, -1);
  while (studied(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  // best streak: the longest run of consecutive dates
  let best = 0;
  let run = 0;
  let previous = null;
  for (const day of days) {
    if (day.reviews <= 0) continue;
    run = previous && addDays(previous, 1) === day.date ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day.date;
  }

  const total = days.reduce((sum, day) => sum + day.reviews, 0);
  const again = days.reduce((sum, day) => sum + day.again, 0);
  const since = addDays(today, -29); // the last 30 days, today included
  const recent = days.filter((day) => day.date >= since && day.date <= today);
  const recentTotal = recent.reduce((sum, day) => sum + day.reviews, 0);
  const recentAgain = recent.reduce((sum, day) => sum + day.again, 0);

  // accuracy: the share of reviews not answered Again (null when there are none yet)
  const accuracy = (count, misses) => (count ? Math.round(((count - misses) / count) * 100) : null);

  return {
    currentStreak: current,
    bestStreak: Math.max(best, current),
    studiedToday: studied(today),
    reviewsToday: byDate.get(today)?.reviews ?? 0,
    totalReviews: total,
    accuracy: accuracy(total, again),
    accuracy30: accuracy(recentTotal, recentAgain),
    reviews30: recentTotal,
  };
}

// The activity calendar: one column per week (Sunday at the top), ending with the week that
// holds today. Days after today are left out (null). Each cell gets a level from 0 (none)
// to 4 (busiest), scaled to the busiest day shown.
export function activityCalendar({ today, days }, weeks = 53) {
  const byDate = new Map(days.map((day) => [day.date, day.reviews]));
  const [y, m, d] = today.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const start = addDays(today, -weekday - (weeks - 1) * 7);

  const columns = [];
  let max = 0;
  for (let w = 0; w < weeks; w += 1) {
    const column = [];
    for (let i = 0; i < 7; i += 1) {
      const date = addDays(start, w * 7 + i);
      if (date > today) {
        column.push(null);
        continue;
      }
      const reviews = byDate.get(date) ?? 0;
      max = Math.max(max, reviews);
      column.push({ date, reviews });
    }
    columns.push(column);
  }

  const level = (reviews) => (reviews === 0 ? 0 : Math.min(4, Math.ceil((reviews / max) * 4)));
  for (const column of columns) {
    for (const cell of column) if (cell) cell.level = level(cell.reviews);
  }

  // a month label above the first week that starts in that month
  const months = columns.map((column, w) => {
    const first = column[0]?.date ?? addDays(start, w * 7);
    const prev = w > 0 ? addDays(start, (w - 1) * 7) : null;
    return !prev || prev.slice(5, 7) !== first.slice(5, 7) ? first : null;
  });

  return { columns, months, max };
}
