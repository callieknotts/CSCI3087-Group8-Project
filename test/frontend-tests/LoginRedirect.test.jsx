import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../my-app/src/App';
import {vi, afterEach, beforeEach, test, expect} from 'vitest';

// Clicking a mode on the landing page, then logging in, opens that mode (not the library).

beforeEach(() => {
    window.history.replaceState(null, '', '/');
});

afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
});

function reply(status, body) {
    return {ok: status >= 200 && status < 300, status, json: async () => body};
}

function fakeBackend() {
    let loggedIn = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
        if (url === '/api/users/me') return loggedIn ? reply(200, {id: 'u1', username: 'fred'}) : reply(401, null);
        if (url === '/api/users/auth/login') {
            loggedIn = true;
            return reply(200, {});
        }
        if (url === '/api/decks/') return reply(200, [{id: 'h', deckname: 'History', description: null}]);
        if (url.endsWith('/subdecks/')) return reply(500, null);
        return reply(200, []);
    });
}

async function logIn(user) {
    await user.type(screen.getByLabelText('Email or username'), 'fred');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', {name: 'Log in'}));
}

test('clicking Quiz, then logging in, opens the Quiz deck picker', async () => {
    fakeBackend();
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', {name: /Quiz: log in to try it/}));
    await logIn(user);

    expect(await screen.findByRole('heading', {name: 'Quiz'})).toBeInTheDocument();
    expect(window.location.pathname).toBe('/study/quiz');
    expect(await screen.findByRole('link', {name: 'Quiz: all of History'})).toHaveAttribute('href', '/decks/h/quiz');
});

test('clicking AI mode, then logging in, opens AI mode', async () => {
    fakeBackend();
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', {name: /AI mode: log in to try it/}));
    await logIn(user);

    expect(await screen.findByRole('heading', {name: 'Turn your notes into flashcards'})).toBeInTheDocument();
    expect(window.location.pathname).toBe('/ai');
});

test('the plain Log in button still opens the library', async () => {
    fakeBackend();
    const user = userEvent.setup();
    render(<App />);

    await user.click((await screen.findAllByRole('button', {name: 'Log in'}))[0]);
    await logIn(user);

    expect(await screen.findByRole('heading', {name: 'Library'})).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
});
