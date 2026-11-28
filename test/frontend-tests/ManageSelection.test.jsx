import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter, Outlet, Route, Routes, useLocation} from 'react-router-dom';
import ManagePage from '../../my-app/src/pages/ManagePage';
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
        content: {front: {text: 'front ' + id, image_key: null}, back: {text: 'back ' + id, image_key: null}},
    };
}

// one deck "Biology" with a subdeck "Cells"
function fakeBackend() {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        if (url === '/api/decks/') return reply(200, [{id: 'b', deckname: 'Biology', description: 'bio'}]);
        if (url === '/api/decks/b/subdecks/') return reply(200, [{id: 's', subdeckname: 'Cells'}]);
        if (url === '/api/decks/b/cards/') return reply(200, [card('1'), card('2', 's')]);
        if (url === '/api/decks/b/cards/?subdeck_id=s') return reply(200, [card('2', 's')]);
        return reply(500, null);
    });
}

// shows the address's query string so the tests can check what the page put there
function Where() {
    return <output data-testid="where">{useLocation().search}</output>;
}

function renderAt(address) {
    return render(
        <MemoryRouter initialEntries={[address]}>
            <Routes>
                <Route element={<Outlet context={{user: {id: 'u1'}, onUnauthorized: () => {}}} />}>
                    <Route path="manage" element={<ManagePage />} />
                </Route>
            </Routes>
            <Where />
        </MemoryRouter>
    );
}

test('opens with the deck from the address selected', async () => {
    fakeBackend();
    renderAt('/manage?select=b');

    expect(await screen.findByRole('button', {name: 'Make cards from my notes'})).toBeInTheDocument();
    expect(document.querySelector('.node.sel')).not.toBeNull();
});

test('opens with a subdeck from the address selected, and its deck opened in the sidebar', async () => {
    fakeBackend();
    renderAt('/manage?select=s');

    expect(await screen.findByRole('button', {name: 'Make cards from my notes'})).toBeInTheDocument();
    expect(screen.getAllByText(/Cards go into ‘Cells’/).length).toBeGreaterThan(0);
    await waitFor(() => expect(document.querySelector('.node.sel')).not.toBeNull()); // the subdeck is visible
});

test('nothing is selected when the address has no selection', async () => {
    fakeBackend();
    renderAt('/manage');

    expect(await screen.findByText('Pick or create a deck')).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Make cards from my notes'})).not.toBeInTheDocument();
});

test('an unknown id in the address is cleared once the decks have loaded', async () => {
    fakeBackend();
    renderAt('/manage?select=does-not-exist');

    await screen.findByText('Pick or create a deck');
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^$/));
});

test('choosing a deck puts it in the address', async () => {
    fakeBackend();
    const user = userEvent.setup();
    renderAt('/manage');
    await screen.findByText('Pick or create a deck');

    await user.click(screen.getAllByText('Biology')[0]);

    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('?select=b'));
    expect(await screen.findByRole('button', {name: 'Make cards from my notes'})).toBeInTheDocument();
});
