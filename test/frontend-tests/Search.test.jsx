import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter, Outlet, Route, Routes} from 'react-router-dom';
import SearchPage from '../../my-app/src/pages/SearchPage';
import {matches, filterLibrary, searchEverything} from '../../my-app/src/utils/searchLibrary';
import {vi, afterEach, test, expect} from 'vitest';

afterEach(() => {
    vi.restoreAllMocks();
});

function reply(status, body) {
    return {ok: status >= 200 && status < 300, status, json: async () => body};
}

function card(id, deckId, front, back, subdeckId = null) {
    return {
        id,
        deck_id: deckId,
        subdeck_id: subdeckId,
        position: 0,
        content: {front: {text: front, image_key: null}, back: {text: back, image_key: null}},
    };
}

const DECKS = [
    {id: 'b', deckname: 'Biology 101', description: 'Intro to life'},
    {id: 'c', deckname: 'Chemistry', description: null},
];
const SUBDECKS = {b: [{id: 's1', deck_id: 'b', subdeckname: 'Cell Biology'}]};
const CARDS = {
    b: [
        card('c1', 'b', 'What is the powerhouse of the cell?', 'The mitochondrion', 's1'),
        card('c2', 'b', 'What is DNA?', 'Genetic material'),
    ],
    c: [card('c3', 'c', 'Symbol for gold', 'Au')],
};

// Chemistry has no subdecks, which the backend answers with a 500
function fakeBackend() {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        if (url === '/api/decks/') return reply(200, DECKS);
        const subs = url.match(/^\/api\/decks\/(\w+)\/subdecks\/$/);
        if (subs) return SUBDECKS[subs[1]] ? reply(200, SUBDECKS[subs[1]]) : reply(500, null);
        const cards = url.match(/^\/api\/decks\/(\w+)\/cards\/$/);
        if (cards) return reply(200, CARDS[cards[1]] ?? []);
        return reply(500, null);
    });
}

function renderAt(address) {
    return render(
        <MemoryRouter initialEntries={[address]}>
            <Routes>
                <Route element={<Outlet context={{user: {id: 'u1'}, onUnauthorized: () => {}}} />}>
                    <Route path="search" element={<SearchPage />} />
                </Route>
            </Routes>
        </MemoryRouter>
    );
}

test('matches ignores case and needs every word', () => {
    expect(matches('Cell Biology', 'cell')).toBe(true);
    expect(matches('Cell Biology', 'biology cell')).toBe(true);
    expect(matches('Cell Biology', 'cell chemistry')).toBe(false);
    expect(matches('anything', '   ')).toBe(true);
});

test('filterLibrary keeps matching decks, or only the matching subdecks, and opens those decks', () => {
    const library = [
        {id: 'b', deckname: 'Biology', description: null, subdecks: [{id: 's1', subdeckname: 'Cells'}, {id: 's2', subdeckname: 'Zoology'}]},
        {id: 'c', deckname: 'Chemistry', description: null, subdecks: []},
    ];

    const byDeck = filterLibrary(library, 'chem');
    expect(byDeck.decks.map((d) => d.id)).toEqual(['c']);
    expect(byDeck.autoOpen.size).toBe(0);

    const bySub = filterLibrary(library, 'zoo');
    expect(bySub.decks.map((d) => d.id)).toEqual(['b']);
    expect(bySub.decks[0].subdecks.map((s) => s.id)).toEqual(['s2']);
    expect(bySub.autoOpen.has('b')).toBe(true);

    expect(filterLibrary(library, '').decks).toHaveLength(2);
});

test('searchEverything finds decks, subdecks and cards by their text', () => {
    const data = {
        decks: DECKS,
        subdecks: SUBDECKS.b,
        cards: [...CARDS.b, ...CARDS.c],
    };
    const result = searchEverything(data, 'cell');
    expect(result.decks).toHaveLength(0);
    expect(result.subdecks.map((s) => s.deckname)).toEqual(['Biology 101']);
    expect(result.cards.map((c) => c.id)).toEqual(['c1']);
    expect(result.cards[0].subdeckname).toBe('Cell Biology');
});

test('The search page lists matching decks, subdecks and cards as links', async () => {
    fakeBackend();
    renderAt('/search?q=cell');

    expect(await screen.findByText(/2 results for/)).toBeInTheDocument();
    expect(screen.getByRole('link', {name: /^Cell Biology\s*in Biology 101$/})).toHaveAttribute('href', '/decks/b/subdecks/s1');
    expect(screen.getByRole('link', {name: /powerhouse of the cell/})).toHaveAttribute('href', '/decks/b/subdecks/s1');
});

test('A card with no subdeck links to its deck, and an answer can be searched too', async () => {
    fakeBackend();
    renderAt('/search?q=genetic');

    expect(await screen.findByRole('link', {name: /What is DNA/})).toHaveAttribute('href', '/decks/b');
});

test('A deck found by its description shows up, and a deck with no subdecks is not an error', async () => {
    fakeBackend();
    renderAt('/search?q=intro');

    expect(await screen.findByRole('link', {name: /Biology 101/})).toHaveAttribute('href', '/decks/b');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('The search page says when nothing matches', async () => {
    fakeBackend();
    renderAt('/search?q=zzzz');

    expect(await screen.findByText(/Nothing matches/)).toBeInTheDocument();
});

test('An empty search asks the user to type something', () => {
    fakeBackend();
    renderAt('/search');

    expect(screen.getByText(/Type something in the search box/)).toBeInTheDocument();
});

test('A failed load shows an error with a Try again button', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => reply(503, {detail: 'down'}));
    renderAt('/search?q=cell');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Try again'})).toBeInTheDocument();
});
