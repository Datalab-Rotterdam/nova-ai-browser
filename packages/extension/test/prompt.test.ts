import { describe, expect, it } from 'vitest';
import { chatSystemPrompt, systemPrompt, timeLine, todayLine } from '../src/sidepanel/agent/prompt';

describe('date and time in the prompt', () => {
    const now = new Date(2026, 10, 28, 0, 30);

    it('gives the local date with the weekday, not the UTC date', () => {
        expect(todayLine(now)).toBe('Today is Saturday, 28 November 2026.');
    });

    it('gives the time and the time zone', () => {
        expect(timeLine(now)).toMatch(/^The time now is 00:30 \S+/);
    });

    it('puts the time last in both prompts, so the rest stays the same minute to minute', () => {
        for (const prompt of [chatSystemPrompt(now), systemPrompt({ vision: true, textTools: true, tools: [], now })]) {
            expect(prompt).toContain(todayLine(now));
            expect(prompt.endsWith(timeLine(now))).toBe(true);
        }
    });
});
