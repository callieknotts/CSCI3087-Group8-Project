import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {vi, test, expect} from 'vitest';
import LandingPage from '../../my-app/src/pages/LandingPage';
import LoginPage from '../../my-app/src/pages/LoginPage';
import SignupPage from '../../my-app/src/pages/SignupPage';

test('Landing page shows the headline and the study features', () => {
    render(<LandingPage onLogin={() => {}} onSignup={() => {}} />);

    expect(screen.getByRole('heading', {name: 'How do you want to study?'})).toBeInTheDocument();
    expect(screen.getByText('Flashcards')).toBeInTheDocument();
    expect(screen.getByText('Quiz')).toBeInTheDocument();
    expect(screen.getByText('Repetition')).toBeInTheDocument();
});

test('Log in and Sign up buttons call the right handlers', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    const onSignup = vi.fn();
    render(<LandingPage onLogin={onLogin} onSignup={onSignup} />);

    await user.click(screen.getAllByRole('button', {name: 'Log in'})[0]);
    expect(onLogin).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', {name: 'Sign up'}));
    await user.click(screen.getByRole('button', {name: 'Sign up for free'}));
    expect(onSignup).toHaveBeenCalledTimes(2);
});

test('Clicking a feature preview sends the visitor to log in', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    render(<LandingPage onLogin={onLogin} onSignup={() => {}} />);

    await user.click(screen.getByRole('button', {name: /Flashcards: log in to try it/}));
    await user.click(screen.getByRole('button', {name: /AI cards: log in to try it/}));
    expect(onLogin).toHaveBeenCalledTimes(2);
});

test('The landing page has no links, so nothing opens without logging in', () => {
    render(<LandingPage onLogin={() => {}} onSignup={() => {}} />);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
});

test('Login and Signup show a Back to home button only when given onBack', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();

    const {unmount} = render(<LoginPage onBack={onBack} />);
    await user.click(screen.getByRole('button', {name: /Back to home/}));
    expect(onBack).toHaveBeenCalledTimes(1);
    unmount();

    render(<SignupPage onSwitchToLogin={() => {}} onBack={onBack} />);
    await user.click(screen.getByRole('button', {name: /Back to home/}));
    expect(onBack).toHaveBeenCalledTimes(2);
});

test('Without onBack there is no Back to home button', () => {
    render(<LoginPage />);
    expect(screen.queryByRole('button', {name: /Back to home/})).not.toBeInTheDocument();
});
