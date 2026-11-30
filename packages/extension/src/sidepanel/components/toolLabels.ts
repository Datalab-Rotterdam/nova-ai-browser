/** What tool calls are called in the panel: a tool step's title, detail and icon, and the step group's line. */
import type { Icons } from '$lib/client-lib/components/icons/Icon.svelte';
import { t } from '../../lib/i18n/core';

const ICONS: Record<string, Icons> = {
    tabs_context: 'window-stack', tabs_create: 'window-plus', tabs_close: 'x-square', navigate: 'globe2', read_page: 'diagram-3',
    find: 'search', form_input: 'input-cursor-text', get_page_text: 'file-earmark-text', javascript_tool: 'terminal',
    read_console_messages: 'list-columns-reverse', read_network_requests: 'broadcast', resize_window: 'arrows-fullscreen',
    wait_for: 'hourglass-split', extract_table: 'table', highlight: 'highlighter', upload_file: 'cloud-upload'
};

export function toolTitle(name: string, args: Record<string, unknown>): string {
    if (name === 'computer') {
        return args.action === 'screenshot' && args.full_page
            ? t.steps.fullPageScreenshot
            : t.steps.actions[String(args.action)] ?? String(args.action ?? t.steps.computer);
    }
    return t.steps.tools[name] ?? name;
}

export function toolDetail(name: string, args: Record<string, unknown>): string {
    if (name === 'computer') {
        if (args.text) return String(args.text);
        if (args.ref) return String(args.ref);
        if (Array.isArray(args.coordinate)) return args.coordinate.map((n) => Math.round(Number(n))).join(', ');
        if (args.scroll_direction) return String(args.scroll_direction);
        return '';
    }
    if (name === 'navigate' || name === 'tabs_create') return String(args.url ?? '');
    if (name === 'find') return String(args.query ?? '');
    if (name === 'form_input') return `${String(args.ref ?? '')} = ${String(args.value ?? '')}`;
    if (name === 'wait_for') {
        const target = String(args.text ?? args.selector ?? args.ref ?? '');
        const idle = args.network_idle ? t.steps.networkIdle : '';
        return [target && (args.gone ? t.steps.gone(target) : target), idle].filter(Boolean).join(' · ');
    }
    if (name === 'highlight') return String(args.label ?? args.text ?? args.ref ?? '');
    if (name === 'extract_table') return [args.index !== undefined ? `#${String(args.index)}` : String(args.ref ?? ''), String(args.format ?? '')].filter(Boolean).join(' ');
    if (name === 'upload_file') {
        const paths = Array.isArray(args.paths) ? args.paths : [args.paths];
        return paths.map((path) => String(path ?? '').split(/[\\/]/).pop()).filter(Boolean).join(', ');
    }
    return '';
}

/** Bootstrap icon for the kind of call. */
export function toolIcon(name: string, args: Record<string, unknown>): Icons {
    if (name === 'computer') {
        if (args.action === 'screenshot' || args.action === 'zoom') return 'camera';
        return args.action === 'type' || args.action === 'key' ? 'keyboard' : 'cursor';
    }
    return ICONS[name] ?? 'tools';
}
