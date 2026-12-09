import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter, Outlet, Route, Routes} from 'react-router-dom';
import AiCardsPage from '../../my-app/src/pages/AiCardsPage';
import {vi, afterEach, test, expect} from 'vitest';

// AI mode opened from the wand in the header (/ai): the user picks where the cards go.

afterEach(() => {
    vi.restoreAllMocks();
});

function reply(status, body) {
    return {ok: status >= 200 && status < 300, status, json: async () => body};
}

const DRAFTS = [
    {front: 'What is mitosis?', back: 'Cell division'},
    {front: 'What is meiosis?', back: 'Makes gametes'},
];

function cardIn(deckId, subdeckId = null) {
    return {id: Math.random().toString(), deck_id: deckId, subdeck_id: subdeckId, position: 0,
        content: {front: {text: 'f', image_key: null}, back: {text: 'b', image_key: null}}};
}

// two decks: Biology (with subdeck Cells, 1 loose card + 2 in Cells) and History (no subdecks)
function fakeBackend({decks = null, generate = () => reply(200, {cards: DRAFTS})} = {}) {
    const created = [];
    const createdDecks = [];
    const deleted = [];
    const deckList = decks ?? [
        {id: 'b', deckname: 'Biology', description: null},
        {id: 'h', deckname: 'History', description: null},
    ];
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
        const method = options.method ?? 'GET';
        if (url === '/api/decks/' && method === 'GET') return reply(200, deckList);
        if (url === '/api/decks/' && method === 'POST') {
            const body = JSON.parse(options.body);
            const deck = {id: 'new-deck', deckname: body.deckname, description: null};
            createdDecks.push(deck);
            return reply(200, deck);
        }
        if (url === '/api/decks/b/subdecks/') return reply(200, [{id: 's', subdeckname: 'Cells'}]);
        if (url.endsWith('/subdecks/')) return reply(500, null); // "no subdecks"
        if (url === '/api/decks/b/cards/' && method === 'GET') return reply(200, [cardIn('b'), cardIn('b', 's'), cardIn('b', 's')]);
        if (url === '/api/decks/b/cards/?subdeck_id=s') return reply(200, [cardIn('b', 's'), cardIn('b', 's')]);
        if (url === '/api/decks/h/cards/' && method === 'GET') return reply(200, []);
        if (/\/ai\/cards$/.test(url)) return generate(url);
        if (/\/cards\/$/.test(url) && method === 'POST') {
            const body = JSON.parse(options.body);
            created.push({url, ...body});
            return reply(200, {id: 'c' + created.length, ...body});
        }
        if (method === 'DELETE') {
            deleted.push(url);
            return reply(200, null);
        }
        return reply(500, null);
    });
    return {spy, created, createdDecks, deleted};
}

function renderAi() {
    return render(
        <MemoryRouter initialEntries={['/ai']}>
            <Routes>
                <Route element={<Outlet context={{user: {id: 'u1'}, onUnauthorized: () => {}}} />}>
                    <Route path="ai" element={<AiCardsPage />} />
                </Route>
            </Routes>
        </MemoryRouter>
    );
}

test('shows the AI mode header and the Write / Review / Add steps', async () => {
    fakeBackend();
    renderAi();

    expect(await screen.findByRole('heading', {name: 'Turn your notes into flashcards'})).toBeInTheDocument();
    const steps = screen.getByRole('list', {name: 'Steps'});
    expect(steps).toHaveTextContent(/Write.*Review.*Add/);
    expect(screen.getByText('Write').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('link', {name: /Library/})).toHaveAttribute('href', '/');
});

test('cards go into the chosen deck and subdeck, after the cards already there', async () => {
    const {spy, created} = fakeBackend();
    const user = userEvent.setup();
    renderAi();

    await user.selectOptions(await screen.findByLabelText('Deck'), 'b');
    await user.selectOptions(screen.getByLabelText('Subdeck'), 's');
    await user.type(screen.getByLabelText('Your notes'), 'Cells divide.');
    await user.click(screen.getByRole('button', {name: 'Make flashcards'}));

    expect(await screen.findByText(/Check the cards before adding them/)).toBeInTheDocument();
    expect(screen.getByText('Review').closest('li')).toHaveAttribute('aria-current', 'step');
    expect(spy.mock.calls.some(([url]) => url === '/api/decks/b/ai/cards')).toBe(true);

    await user.click(screen.getByRole('button', {name: 'Add 2 cards'}));
    expect(await screen.findByText(/Added 2 cards to Cells/)).toBeInTheDocument();
    expect(created.map((c) => [c.url, c.subdeck_id, c.position])).toEqual([
        ['/api/decks/b/cards/', 's', 2],
        ['/api/decks/b/cards/', 's', 3],
    ]);
    expect(screen.getByRole('link', {name: 'Study them now'})).toHaveAttribute('href', '/decks/b/subdecks/s/flashcards');
});

test('with no decks yet, it makes a new deck with the name the user typed', async () => {
    const {createdDecks, created} = fakeBackend({decks: []});
    const user = userEvent.setup();
    renderAi();

    // "+ New deck…" is already chosen, and Make flashcards waits for a name
    await user.type(await screen.findByLabelText('Your notes'), 'Cells divide.');
    expect(screen.getByRole('button', {name: 'Make flashcards'})).toBeDisabled();
    await user.type(screen.getByLabelText('New deck name'), 'Cell biology');
    await user.click(screen.getByRole('button', {name: 'Make flashcards'}));

    await screen.findByText(/Check the cards before adding them/);
    expect(createdDecks.map((d) => d.deckname)).toEqual(['Cell biology']);
    await user.click(screen.getByRole('button', {name: 'Add 2 cards'}));
    await screen.findByText(/Added 2 cards to Cell biology/);
    expect(created.map((c) => [c.url, c.subdeck_id, c.position])).toEqual([
        ['/api/decks/new-deck/cards/', null, 0],
        ['/api/decks/new-deck/cards/', null, 1],
    ]);
});

test('a new deck name that is already used cannot be sent', async () => {
    fakeBackend();
    const user = userEvent.setup();
    renderAi();

    await user.selectOptions(await screen.findByLabelText('Deck'), 'new');
    await user.type(screen.getByLabelText('New deck name'), 'History');
    await user.type(screen.getByLabelText('Your notes'), 'Some notes');

    expect(screen.getByText('You already have a deck with that name.')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Make flashcards'})).toBeDisabled();
});

test('if the AI fails, the new deck it made is removed again and the notes are kept', async () => {
    const {deleted} = fakeBackend({decks: [], generate: () => reply(503, {detail: 'AI is down.'})});
    const user = userEvent.setup();
    renderAi();

    await user.type(await screen.findByLabelText('New deck name'), 'Cell biology');
    await user.type(screen.getByLabelText('Your notes'), 'Cells divide.');
    await user.click(screen.getByRole('button', {name: 'Make flashcards'}));

    expect(await screen.findByRole('alert')).toHaveTextContent('AI is down.');
    expect(deleted).toEqual(['/api/decks/new-deck']);
    expect(screen.getByLabelText('New deck name')).toHaveValue('Cell biology');
    expect(screen.getByLabelText('Your notes')).toHaveValue('Cells divide.');
});
