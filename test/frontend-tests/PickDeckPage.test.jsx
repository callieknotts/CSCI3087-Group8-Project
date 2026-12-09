import {render, screen} from '@testing-library/react';
import {MemoryRouter, Outlet, Route, Routes} from 'react-router-dom';
import PickDeckPage from '../../my-app/src/pages/PickDeckPage';
import {afterLoginPath} from '../../my-app/src/utils/studyModes';
import {vi, afterEach, test, expect} from 'vitest';

afterEach(() => {
    vi.restoreAllMocks();
});

function reply(status, body) {
    return {ok: status >= 200 && status < 300, status, json: async () => body};
}

function fakeBackend(decks) {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        if (url === '/api/decks/') return reply(200, decks);
        if (url === '/api/decks/b/subdecks/') return reply(200, [{id: 's', subdeckname: 'Cells'}]);
        if (url.endsWith('/subdecks/')) return reply(500, null);
        return reply(500, null);
    });
}

function renderAt(address) {
    return render(
        <MemoryRouter initialEntries={[address]}>
            <Routes>
                <Route element={<Outlet context={{user: {id: 'u1'}, onUnauthorized: () => {}}} />}>
                    <Route path="study/:mode" element={<PickDeckPage />} />
                </Route>
            </Routes>
        </MemoryRouter>
    );
}

const DECKS = [
    {id: 'b', deckname: 'Biology', description: 'Cells and more'},
    {id: 'h', deckname: 'History', description: null},
];

test('the quiz picker links every deck, subdeck and the starred cards to Quiz mode', async () => {
    fakeBackend(DECKS);
    renderAt('/study/quiz');

    expect(screen.getByRole('heading', {name: 'Quiz'})).toBeInTheDocument();
    expect(await screen.findByRole('link', {name: 'Quiz: all of Biology'})).toHaveAttribute('href', '/decks/b/quiz');
    expect(screen.getByRole('link', {name: 'Quiz: all of History'})).toHaveAttribute('href', '/decks/h/quiz');
    expect(screen.getByRole('link', {name: 'Quiz: subdeck Cells in Biology'})).toHaveAttribute('href', '/decks/b/subdecks/s/quiz');
    expect(screen.getByRole('link', {name: /All my starred cards/})).toHaveAttribute('href', '/flashcards/starred/quiz');
});

test.each([
    ['flashcards', 'Flashcards', '/decks/h/flashcards'],
    ['type', 'Type it out', '/decks/h/type-it-out'],
    ['frontback', 'Front & back', '/decks/h/front-and-back'],
    ['repetition', 'Repetition', '/decks/h/repetition'],
])('the %s picker opens that mode', async (mode, title, href) => {
    fakeBackend(DECKS);
    renderAt(`/study/${mode}`);
    expect(await screen.findByRole('link', {name: `${title}: all of History`})).toHaveAttribute('href', href);
});

test('with no decks it offers AI mode and creating a deck', async () => {
    fakeBackend([]);
    renderAt('/study/quiz');
    expect(await screen.findByRole('link', {name: 'Make cards with AI mode'})).toHaveAttribute('href', '/ai');
    expect(screen.getByRole('link', {name: 'Create a deck'})).toHaveAttribute('href', '/manage');
});

test('an unknown mode shows page not found', () => {
    fakeBackend(DECKS);
    renderAt('/study/nope');
    expect(screen.getByRole('heading', {name: 'Page not found'})).toBeInTheDocument();
});

test('each landing page card leads to its own page after login', () => {
    expect(afterLoginPath('quiz')).toBe('/study/quiz');
    expect(afterLoginPath('flashcards')).toBe('/study/flashcards');
    expect(afterLoginPath('ai')).toBe('/ai');
    expect(afterLoginPath(null)).toBe(null);
});
