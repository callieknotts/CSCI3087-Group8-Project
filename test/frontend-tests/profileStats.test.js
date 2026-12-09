import {test, expect} from 'vitest';
import {activityCalendar, addDays, historyStats, libraryStats} from '../../my-app/src/utils/profileStats';

const DAY = 86_400_000;

function state(cardId, intervalDays, dueInDays = 1) {
    return {card_id: cardId, interval_days: intervalDays, due_at: new Date(Date.now() + dueInDays * DAY).toISOString()};
}

test('addDays moves across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09'); // US daylight saving change
});

test('library stats: totals, starred, card stages, due now and biggest decks', () => {
    const decks = [
        {id: 'b', deckname: 'Biology', subdecks: [{id: 's1'}, {id: 's2'}], cards: [{id: 'c1'}, {id: 'c2'}, {id: 'c3'}, {id: 'c4'}]},
        {id: 'h', deckname: 'History', subdecks: [], cards: [{id: 'c5'}]},
        {id: 'e', deckname: 'Empty', subdecks: [], cards: []},
    ];
    const states = new Map([
        ['c2', state('c2', 10 / 1440, 5 / 1440)], // learning (pressed Again)
        ['c3', state('c3', 5, -1)], // young, due
        ['c4', state('c4', 30, 10)], // mature, not due
    ]);
    const stats = libraryStats(decks, states, new Set(['c1', 'c5', 'not-mine']));

    expect(stats).toMatchObject({decks: 3, subdecks: 2, cards: 5, starred: 2});
    expect(stats.progress).toEqual({new: 2, learning: 1, young: 1, mature: 1});
    expect(stats.dueNow).toEqual({new: 2, learn: 1, due: 1});
    expect(stats.biggest).toEqual([
        {id: 'b', name: 'Biology', cards: 4},
        {id: 'h', name: 'History', cards: 1},
    ]);
});

test('streak counts days in a row up to today, and yesterday still counts before you study today', () => {
    const days = (...dates) => dates.map((date) => ({date, reviews: 3, again: 1}));
    const run = days('2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08');

    const notYetToday = historyStats({today: '2026-12-09', days: run});
    expect(notYetToday.currentStreak).toBe(2); // Dec 7 and 8
    expect(notYetToday.studiedToday).toBe(false);
    expect(notYetToday.bestStreak).toBe(4); // Dec 1 to 4

    const studiedToday = historyStats({today: '2026-12-09', days: [...run, ...days('2026-12-09')]});
    expect(studiedToday.currentStreak).toBe(3);

    const broken = historyStats({today: '2026-12-11', days: run});
    expect(broken.currentStreak).toBe(0);
});

test('reviews and accuracy: today, all time and the last 30 days', () => {
    const stats = historyStats({
        today: '2026-12-09',
        days: [
            {date: '2026-10-01', reviews: 10, again: 10}, // older than 30 days
            {date: '2026-11-15', reviews: 8, again: 2},
            {date: '2026-12-09', reviews: 12, again: 1},
        ],
    });
    expect(stats.reviewsToday).toBe(12);
    expect(stats.totalReviews).toBe(30);
    expect(stats.reviews30).toBe(20);
    expect(stats.accuracy30).toBe(85); // 17 of 20 not Again
    expect(stats.accuracy).toBe(57); // 17 of 30
});

test('with no reviews, accuracy is unknown rather than 0%', () => {
    const stats = historyStats({today: '2026-12-09', days: []});
    expect(stats).toMatchObject({currentStreak: 0, bestStreak: 0, totalReviews: 0, accuracy: null, accuracy30: null});
});

test('the calendar ends with the week holding today, Sunday first, with busier days darker', () => {
    // 2026-12-09 is a Wednesday
    const {columns} = activityCalendar(
        {today: '2026-12-09', days: [{date: '2026-12-09', reviews: 8, again: 0}, {date: '2026-12-07', reviews: 2, again: 0}]},
        2
    );
    expect(columns).toHaveLength(2);
    expect(columns[0][0].date).toBe('2026-11-29'); // a Sunday
    const thisWeek = columns[1];
    expect(thisWeek[0].date).toBe('2026-12-06');
    expect(thisWeek[3]).toMatchObject({date: '2026-12-09', reviews: 8, level: 4});
    expect(thisWeek[1]).toMatchObject({date: '2026-12-07', reviews: 2, level: 1});
    expect(thisWeek[2].level).toBe(0);
    expect(thisWeek.slice(4)).toEqual([null, null, null]); // the rest of the week hasn't happened
});
