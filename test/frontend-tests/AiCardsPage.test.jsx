import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter, Outlet, Route, Routes} from 'react-router-dom';
import AiCardsPage from '../../my-app/src/pages/AiCardsPage';
import {vi, afterEach, test, expect} from 'vitest';

afterEach(() => {
    vi.restoreAllMocks();
});

function reply(status, body) {
    return {ok: status >= 200 && status < 300, status, json: async () => body};
}

function card(id, subdeckId = null) {
    return {
        id,
        deck_id: 'b',
        subdeck_id: subdeckId,
        position: 0,
        content: {front: {text: 'f' + id, image_key: null}, back: {text: 'b' + id, image_key: null}},
    };
}

const DRAFTS = [
    {front: 'What is mitosis?', back: 'Cell division'},
    {front: 'What is meiosis?', back: 'Makes gametes'},
    {front: 'What is a cell?', back: 'Basic unit of life'},
];

// the deck has 2 loose cards and 1 card inside subdeck "s"
function fakeBackend({generate = () => reply(200, {cards: DRAFTS}), createStatus = () => 200} = {}) {
    const created = [];
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options = {}) => {
        if (url === '/api/stars/') return reply(200, {card_ids: []});
        if (url === '/api/decks/b') return reply(200, {id: 'b', deckname: 'Biology'});
        if (url === '/api/decks/b/subdecks/s') return reply(200, {id: 's', subdeckname: 'Cells'});
        if (url === '/api/decks/b/cards/' && !options.method) {
            return reply(200, [card('1'), card('2'), card('3', 's')]);
        }
        if (url === '/api/decks/b/cards/?subdeck_id=s') return reply(200, [card('3', 's')]);
        if (url === '/api/decks/b/ai/cards') return generate(JSON.parse(options.body));
        if (url === '/api/decks/b/cards/' && options.method === 'POST') {
            const body = JSON.parse(options.body);
            const status = createStatus(created.length);
            if (status !== 200) return reply(status, {detail: 'Could not save that card.'});
            created.push(body);
            return reply(200, {id: 'new' + created.length, ...body});
        }
        return reply(500, null);
    });
    return {spy, created};
}

function renderAt(address, state = null) {
    return render(
        <MemoryRouter initialEntries={[{pathname: address, state}]}>
            <Routes>
                <Route element={<Outlet context={{user: {id: 'u1'}, onUnauthorized: () => {}}} />}>
                    <Route path="decks/:deckId/ai-cards" element={<AiCardsPage />} />
                    <Route path="decks/:deckId/subdecks/:subdeckId/ai-cards" element={<AiCardsPage />} />
                </Route>
            </Routes>
        </MemoryRouter>
    );
}

async function writeNotesAndGenerate(user, notes = 'Cells divide by mitosis.') {
    await user.type(await screen.findByLabelText('Your notes'), notes);
    await user.click(screen.getByRole('button', {name: 'Make flashcards'}));
}

test('the Make flashcards button waits for some notes', async () => {
    fakeBackend();
    renderAt('/decks/b/ai-cards');
    expect(await screen.findByRole('button', {name: 'Make flashcards'})).toBeDisabled();
    expect(screen.getByText(/sent to Google/)).toBeInTheDocument(); // the privacy notice
});

test('sends the notes and count, then shows the suggested cards for checking', async () => {
    const {spy} = fakeBackend();
    const user = userEvent.setup();
    renderAt('/decks/b/ai-cards');

    await user.selectOptions(await screen.findByLabelText('Number of cards'), '5');
    await writeNotesAndGenerate(user);

    expect(await screen.findByText(/Check the cards before adding them/)).toBeInTheDocument();
    expect(screen.getAllByRole('textbox')).toHaveLength(6); // front + back for each of 3 cards
    const call = spy.mock.calls.find(([url]) => url === '/api/decks/b/ai/cards');
    expect(JSON.parse(call[1].body)).toEqual({notes: 'Cells divide by mitosis.', count: 5});
    expect(screen.getByRole('button', {name: 'Add 3 cards'})).toBeInTheDocument();
});

test('adds only the kept cards, with the edits, after the deck\'s own cards', async () => {
    const {created} = fakeBackend();
    const user = userEvent.setup();
    renderAt('/decks/b/ai-cards');
    await writeNotesAndGenerate(user);
    await screen.findByText(/Check the cards before adding them/);

    await user.click(screen.getByLabelText('Keep card 2')); // untick the second card
    const fronts = screen.getAllByRole('textbox').filter((box) => box.value === 'What is mitosis?');
    await user.clear(fronts[0]);
    await user.type(fronts[0], 'Define mitosis');
    await user.click(screen.getByRole('button', {name: 'Add 2 cards'}));

    expect(await screen.findByText(/Added 2 cards to Biology/)).toBeInTheDocument();
    expect(created).toEqual([
        {front_text: 'Define mitosis', back_text: 'Cell division', front_image: null, back_image: null, position: 2, subdeck_id: null},
        {front_text: 'What is a cell?', back_text: 'Basic unit of life', front_image: null, back_image: null, position: 3, subdeck_id: null},
    ]);
});

test('on a subdeck the cards are added to that subdeck', async () => {
    const {created} = fakeBackend();
    const user = userEvent.setup();
    renderAt('/decks/b/subdecks/s/ai-cards');
    await writeNotesAndGenerate(user);
    await screen.findByText(/Check the cards before adding them/);

    await user.click(screen.getByRole('button', {name: 'Add 3 cards'}));

    await screen.findByText(/Added 3 cards to Cells/);
    expect(created.map((c) => [c.subdeck_id, c.position])).toEqual([['s', 1], ['s', 2], ['s', 3]]);
});

test('a failed save keeps the unsaved cards, and trying again adds only those', async () => {
    let failNext = true;
    const {created} = fakeBackend({createStatus: (count) => (count === 1 && failNext ? 500 : 200)});
    const user = userEvent.setup();
    renderAt('/decks/b/ai-cards');
    await writeNotesAndGenerate(user);
    await screen.findByText(/Check the cards before adding them/);

    await user.click(screen.getByRole('button', {name: 'Add 3 cards'}));
    expect(await screen.findByText(/Added 1 of 3/)).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Add 2 cards'})).toBeInTheDocument(); // the saved one is gone

    failNext = false;
    await user.click(screen.getByRole('button', {name: 'Add 2 cards'}));
    await screen.findByText(/Added 3 cards to Biology/);
    expect(created).toHaveLength(3); // nothing was added twice
    expect(created.map((c) => c.position)).toEqual([2, 3, 4]);
});

test('shows the server\'s message when the AI is unavailable', async () => {
    fakeBackend({generate: () => reply(503, {detail: "AI cards aren't set up on this server yet."})});
    const user = userEvent.setup();
    renderAt('/decks/b/ai-cards');
    await writeNotesAndGenerate(user);

    expect(await screen.findByRole('alert')).toHaveTextContent("AI cards aren't set up on this server yet.");
    expect(screen.getByLabelText('Your notes')).toHaveValue('Cells divide by mitosis.'); // the notes are not lost
});

test('notes over the limit cannot be sent', async () => {
    fakeBackend();
    renderAt('/decks/b/ai-cards');
    const box = await screen.findByLabelText('Your notes');
    // typing 30,001 characters one by one is slow: set the value in one go
    fireEvent.change(box, {target: {value: 'a'.repeat(30001)}});

    expect(screen.getByText(/too long/)).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Make flashcards'})).toBeDisabled();
});

test('opened from the create / edit page, it goes back there', async () => {
    fakeBackend();
    const user = userEvent.setup();
    renderAt('/decks/b/ai-cards', {from: '/manage'});

    expect(await screen.findByRole('link', {name: /Create & edit decks/})).toHaveAttribute('href', '/manage?select=b');
    await writeNotesAndGenerate(user);
    await screen.findByText(/Check the cards before adding them/);
    await user.click(screen.getByRole('button', {name: 'Add 3 cards'}));
    await screen.findByText(/Added 3 cards to Biology/);
    expect(screen.getByRole('link', {name: 'Back to creating & editing'})).toHaveAttribute('href', '/manage?select=b');
});

test('offers up to 100 cards and shows an estimated time before starting', async () => {
    fakeBackend();
    renderAt('/decks/b/ai-cards');

    expect(await screen.findByRole('option', {name: 'up to 100'})).toBeInTheDocument();
    expect(screen.queryByRole('option', {name: 'up to 150'})).not.toBeInTheDocument();
    expect(screen.getByText(/Estimated time: about \d+ seconds?/)).toBeInTheDocument();
});

test('asking for 100 cards sends 100', async () => {
    const {spy} = fakeBackend();
    const user = userEvent.setup();
    renderAt('/decks/b/ai-cards');

    await user.selectOptions(await screen.findByLabelText('Number of cards'), '100');
    await writeNotesAndGenerate(user);
    await screen.findByText(/Check the cards before adding them/);

    const call = spy.mock.calls.find(([url]) => url === '/api/decks/b/ai/cards');
    expect(JSON.parse(call[1].body).count).toBe(100);
});

test('a progress bar shows while the AI is working', async () => {
    let release;
    fakeBackend({
        generate: () =>
            new Promise((resolve) => {
                release = () => resolve(reply(200, {cards: DRAFTS}));
            }),
    });
    const user = userEvent.setup();
    renderAt('/decks/b/ai-cards');
    await writeNotesAndGenerate(user);

    expect(await screen.findByRole('progressbar', {name: 'Making cards'})).toBeInTheDocument();
    release();
    await screen.findByText(/Check the cards before adding them/);
    expect(screen.queryByRole('progressbar', {name: 'Making cards'})).not.toBeInTheDocument();
});

test('Keep none and Keep all change every card at once', async () => {
    fakeBackend();
    const user = userEvent.setup();
    renderAt('/decks/b/ai-cards');
    await writeNotesAndGenerate(user);
    await screen.findByText('3 of 3 kept');

    await user.click(screen.getByRole('button', {name: 'Keep none'}));
    expect(screen.getByText('0 of 3 kept')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Add 0 cards'})).toBeDisabled();

    await user.click(screen.getByRole('button', {name: 'Keep all'}));
    expect(screen.getByRole('button', {name: 'Add 3 cards'})).toBeEnabled();
});
