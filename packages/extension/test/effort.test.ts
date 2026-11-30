import { describe, expect, it } from 'vitest';
import { effortToSend, recommendedEffort } from '../src/lib/effort';

const levels = { id: 'm', reasoning_efforts: ['none', 'low', 'medium', 'high', 'xhigh'] };
const onOff = { id: 's', capabilities: ['reasoning'] };

describe('thinking level advice', () => {
    it('advises low for browser tasks and medium for chat', () => {
        expect(recommendedEffort(levels, 'browser')).toBe('low');
        expect(recommendedEffort(levels, 'chat')).toBe('medium');
    });

    it('falls back to a level the model has', () => {
        expect(recommendedEffort({ id: 'x', reasoning_efforts: ['minimal', 'medium', 'high'] }, 'browser')).toBe('minimal');
    });

    it('leaves on/off models and models without levels alone', () => {
        expect(recommendedEffort(onOff, 'browser')).toBeUndefined();
        expect(recommendedEffort({ id: 'plain' }, 'browser')).toBeUndefined();
    });

    it('sends the advice until the user picks a level, then their choice', () => {
        expect(effortToSend(levels, '', 'browser')).toBe('low');
        expect(effortToSend(levels, '', 'chat')).toBe('medium');
        expect(effortToSend(levels, 'xhigh', 'browser')).toBe('xhigh');
        // A level the model lacks follows the advice again.
        expect(effortToSend({ id: 'y', reasoning_efforts: ['low', 'medium'] }, 'xhigh', 'browser')).toBe('low');
    });
});
