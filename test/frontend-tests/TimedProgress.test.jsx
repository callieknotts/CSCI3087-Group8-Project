import {act, render, screen} from '@testing-library/react';
import TimedProgress from '../../my-app/src/components/TimedProgress';
import {vi, afterEach, test, expect} from 'vitest';

afterEach(() => {
    vi.useRealTimers();
});

test('the time bar fills as time passes, but never reaches 100%', () => {
    vi.useFakeTimers();
    render(<TimedProgress estimate={10} />);
    const bar = screen.getByRole('progressbar', {name: 'Making cards'});
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText(/of about 10 seconds/)).toBeInTheDocument();

    act(() => {
        vi.advanceTimersByTime(5000);
    });
    const halfway = Number(bar.getAttribute('aria-valuenow'));
    expect(halfway).toBeGreaterThan(50);
    expect(halfway).toBeLessThan(100);

    act(() => {
        vi.advanceTimersByTime(60000); // far past the estimate
    });
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeLessThan(100);
    expect(screen.getByText(/longer than usual/)).toBeInTheDocument();
});
