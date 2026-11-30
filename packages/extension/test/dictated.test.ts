import { describe, expect, it } from 'vitest';
import { clock, insertDictated } from '../src/sidepanel/dictated';

describe('dictation', () => {
    it('adds dictated text at the caret with spaces around it', () => {
        expect(insertDictated('', 'Hello there.')).toBe('Hello there.');
        expect(insertDictated('Note:', 'water the tulips')).toBe('Note: water the tulips');
        expect(insertDictated('Note: ', 'water the tulips')).toBe('Note: water the tulips');
        expect(insertDictated('Buy and', 'bulbs', 3)).toBe('Buy bulbs and');
        expect(insertDictated('Buy and', 'bulbs', 4)).toBe('Buy bulbs and');
    });

    it('shows recording time as minutes and seconds', () => {
        expect(clock(0)).toBe('0:00');
        expect(clock(65)).toBe('1:05');
    });
});
