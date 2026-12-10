import {render, screen, within} from '@testing-library/react';
import {MemoryRouter, Outlet, Route, Routes} from 'react-router-dom';
import ProfileStats from '../../my-app/src/components/ProfileStats';
import {vi, afterEach, test, expect} from 'vitest';

afterEach(() => {
    vi.restoreAllMocks();
});

function reply(status, body) {
    return {ok: status >= 200 && status < 300, status, json: async () => body};
}

function card(id, deckId) {
    return {id, deck_id: deckId, subdeck_id: null, position: 0, content: {front: {text: id}, back: {text: id}}};
}

function localToday() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function fakeBackend({summaryStatus = 200} = {}) {
    const today = localToday();
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        if (url === '/api/decks/') return reply(200, [{id: 'b', deckname: 'Biology'}, {id: 'h', deckname: 'History'}]);
        if (url === '/api/decks/b/subdecks/') return reply(200, [{id: 's', subdeckname: 'Cells'}]);
        if (url.endsWith('/subdecks/')) return reply(500, null);
        if (url === '/api/decks/b/cards/') return reply(200, [card('c1', 'b'), card('c2', 'b'), card('c3', 'b')]);
        if (url === '/api/decks/h/cards/') return reply(200, [card('c4', 'h')]);
        if (url === '/api/stars/') return reply(200, {card_ids: ['c1']});
        if (url === '/api/reviews/states') {
            return reply(200, {
                states: [{card_id: 'c2', interval_days: 30, due_at: new Date(Date.now() + 9e8).toISOString()}],
                new_card_intervals: {again: 0.007, hard: 1, good: 1, easy: 4},
            });
        }
        if (url.startsWith('/api/reviews/summary')) {
            return reply(summaryStatus, {today, days: [{date: today, reviews: 4, again: 1}]});
        }
        return reply(404, null);
    });
}

function renderStats() {
    return render(
        <MemoryRouter>
            <Routes>
                <Route element={<Outlet context={{onUnauthorized: () => {}}} />}>
                    <Route path="*" element={<ProfileStats />} />
                </Route>
            </Routes>
        </MemoryRouter>
    );
}

const tile = (label) => screen.getByText(label, {selector: '.pstat-label'}).parentElement;

test('shows library and study numbers, sending the browser time zone', async () => {
    const spy = fakeBackend();
    renderStats();

    expect(await screen.findByText('Decks', {selector: '.pstat-label'})).toBeInTheDocument();
    expect(tile('Decks')).toHaveTextContent('2');
    expect(tile('Decks')).toHaveTextContent('1 subdeck');
    expect(tile('Cards')).toHaveTextContent('4');
    expect(tile('Starred')).toHaveTextContent('1');
    expect(tile('Study streak')).toHaveTextContent('1 day');
    expect(tile('Reviews today')).toHaveTextContent('4');
    expect(tile('Accuracy')).toHaveTextContent('75%');

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(spy.mock.calls.some(([url]) => url === `/api/reviews/summary?tz=${encodeURIComponent(tz)}`)).toBe(true);
});

test('shows card progress, biggest decks, due today and the activity calendar', async () => {
    fakeBackend();
    renderStats();

    const progress = (await screen.findByRole('heading', {name: 'Card progress'})).closest('section');
    expect(within(progress).getByRole('img')).toHaveAccessibleName('New 3, Learning 0, Young 0, Mature 1');

    const biggest = screen.getByRole('heading', {name: 'Biggest decks'}).closest('section');
    const rows = within(biggest).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Biology3');
    expect(within(rows[0]).getByRole('link', {name: 'Biology'})).toHaveAttribute('href', '/decks/b');

    const due = screen.getByRole('heading', {name: 'Due today'}).closest('section');
    expect(due).toHaveTextContent('3New');
    expect(within(due).getByRole('link', {name: /Pick a deck to review/})).toHaveAttribute('href', '/study/repetition');

    expect(screen.getByRole('img', {name: /Reviews per day over the past year/})).toBeInTheDocument();
    expect(screen.getByTitle(/^4 reviews on/)).toHaveClass('pcal-cell--4');
});

test('if the stats fail to load, it says so and offers a retry', async () => {
    fakeBackend({summaryStatus: 500});
    renderStats();
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load your study stats.");
    expect(screen.getByRole('button', {name: 'Try again'})).toBeInTheDocument();
});
