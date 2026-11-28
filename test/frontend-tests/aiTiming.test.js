import {beforeEach, test, expect} from 'vitest';
import {
    baselineSeconds,
    estimateSeconds,
    formatSeconds,
    loadSpeed,
    progressFraction,
    saveSpeed,
} from '../../my-app/src/utils/aiTiming';

beforeEach(() => {
    localStorage.clear();
});

test('more cards and longer notes are estimated to take longer', () => {
    expect(baselineSeconds(100, 0)).toBeGreaterThan(baselineSeconds(10, 0));
    expect(baselineSeconds(10, 20000)).toBeGreaterThan(baselineSeconds(10, 0));
    expect(estimateSeconds(1, 0)).toBeGreaterThanOrEqual(3); // never an absurdly small guess
});

test('the bar starts empty, is mostly full at the estimate, and never reaches 100%', () => {
    expect(progressFraction(0, 20)).toBe(0);
    expect(progressFraction(20, 20)).toBeGreaterThan(0.9);
    expect(progressFraction(20, 20)).toBeLessThan(0.99);
    expect(progressFraction(10000, 20)).toBeLessThan(1);
    expect(progressFraction(5, 20)).toBeLessThan(progressFraction(10, 20)); // always moving forward
});

test('the estimate learns from how long the AI really took', () => {
    expect(loadSpeed()).toBe(1);
    const baseline = baselineSeconds(10, 1000);

    saveSpeed(baseline * 3, baseline); // 3x slower than guessed
    expect(loadSpeed()).toBeGreaterThan(1);
    expect(estimateSeconds(10, 1000)).toBeGreaterThan(Math.round(baseline));

    localStorage.clear();
    saveSpeed(baseline / 3, baseline); // 3x faster
    expect(loadSpeed()).toBeLessThan(1);
});

test('a broken value in storage, or nonsense timings, are ignored', () => {
    localStorage.setItem('ai-cards-speed', 'banana');
    expect(loadSpeed()).toBe(1);
    saveSpeed(0, 10);
    saveSpeed(5, 0);
    expect(localStorage.getItem('ai-cards-speed')).toBe('banana'); // unchanged
});

test('formatSeconds', () => {
    expect(formatSeconds(1)).toBe('1 second');
    expect(formatSeconds(12.4)).toBe('12 seconds');
    expect(formatSeconds(60)).toBe('1 min');
    expect(formatSeconds(95)).toBe('1 min 35 s');
});
