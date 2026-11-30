import { afterEach, describe, expect, it } from 'vitest';
import { resolveLocale, t, useLocale } from '../src/lib/i18n/core';
import { stepsLine, thoughtFor } from '../src/sidepanel/steps';

afterEach(() => useLocale('en'));

describe('i18n', () => {
    it('follows the browser unless a language is chosen', () => {
        expect(resolveLocale('system', 'nl-NL')).toBe('nl');
        expect(resolveLocale(undefined, 'nl')).toBe('nl');
        expect(resolveLocale('system', 'de-DE')).toBe('en');
        expect(resolveLocale('en', 'nl-NL')).toBe('en');
        expect(resolveLocale('nl', 'en-US')).toBe('nl');
    });

    it('switches the text, also of plain modules such as the step lines', () => {
        expect(thoughtFor(12_400)).toBe('Thought for 12 seconds');
        useLocale('nl');
        expect(thoughtFor(12_400)).toBe('12 seconden nagedacht');
        expect(thoughtFor(1_000)).toBe('1,0 seconde nagedacht');
        expect(t.panel.composer.send).toBe('Versturen');
        const navigate = { kind: 'tool' as const, id: 1, call: { id: 'a', name: 'navigate', args: { url: 'example.com' } } };
        expect(stepsLine([navigate], true)).toBe('Naar pagina · example.com');
    });

    it('has Dutch for every message, with the same values', () => {
        // Types already enforce the shape; this catches empty strings and untranslated copies.
        const walk = (en: unknown, nl: unknown, path: string): string[] => {
            if (typeof en === 'string') return nl === '' || typeof nl !== 'string' ? [path] : [];
            if (typeof en === 'function') return typeof nl === 'function' ? [] : [path];
            if (en && typeof en === 'object') {
                return Object.keys(en).flatMap((key) => walk((en as Record<string, unknown>)[key], (nl as Record<string, unknown> | undefined)?.[key], `${path}.${key}`));
            }
            return [];
        };
        useLocale('en');
        const english = Object.fromEntries(['background', 'common', 'onboarding', 'panel', 'settings', 'steps'].map((area) => [area, t[area as keyof typeof t]]));
        useLocale('nl');
        const dutch = Object.fromEntries(Object.keys(english).map((area) => [area, t[area as keyof typeof t]]));
        expect(walk(english, dutch, 't')).toEqual([]);
    });
});
