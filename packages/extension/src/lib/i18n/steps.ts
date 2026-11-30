/** Nova's steps in the chat: tool calls, thinking and the line a group of steps folds into. */
const seconds = (rounded: string) => (rounded === '1.0' ? 'second' : 'seconds');

export const en = {
    tools: {
        tabs_context: 'List tabs',
        tabs_create: 'Open tab',
        tabs_close: 'Close tab',
        navigate: 'Navigate',
        read_page: 'Read page',
        find: 'Find',
        form_input: 'Fill in',
        get_page_text: 'Read text',
        javascript_tool: 'Run JavaScript',
        read_console_messages: 'Read console',
        read_network_requests: 'Read network',
        resize_window: 'Resize window',
        wait_for: 'Wait for',
        extract_table: 'Extract table',
        highlight: 'Highlight',
        upload_file: 'Upload'
    } as Record<string, string>,
    actions: {
        screenshot: 'Screenshot', left_click: 'Click', right_click: 'Right-click', middle_click: 'Middle-click',
        double_click: 'Double-click', triple_click: 'Triple-click', hover: 'Hover', left_click_drag: 'Drag',
        type: 'Type', key: 'Press', scroll: 'Scroll', scroll_to: 'Scroll to', zoom: 'Zoom', wait: 'Wait'
    } as Record<string, string>,
    computer: 'Computer',
    fullPageScreenshot: 'Full-page screenshot',
    screenshot: 'Screenshot',
    networkIdle: 'network idle',
    gone: (target: string) => `${target} gone`,
    thinking: 'Thinking',
    thinkingGlimpse: (glimpse: string) => `Thinking: ${glimpse}`,
    thought: 'Thought',
    thoughtUnderSecond: 'Thought for less than a second',
    thoughtFor: (rounded: string) => `Thought for ${rounded} ${seconds(rounded)}`,
    andMore: (shown: string, more: number) => `${shown} and ${more} more`,
    failed: (line: string, count: number) => `${line} · ${count} failed`,
    count: (n: number) => `${n} ${n === 1 ? 'step' : 'steps'}`,
    input: 'Input',
    output: 'Output',
    open: (name: string) => `Open ${name.toLowerCase()}`,
    zoomHint: 'Open to zoom in',
    shotAlt: 'Screenshot Nova took of the page',
    fullShotAlt: 'Full-page screenshot Nova took of the page',
    save: 'Save'
};

export const nl: typeof en = {
    tools: {
        tabs_context: 'Tabs bekijken',
        tabs_create: 'Tab openen',
        tabs_close: 'Tab sluiten',
        navigate: 'Naar pagina',
        read_page: 'Pagina lezen',
        find: 'Zoeken',
        form_input: 'Invullen',
        get_page_text: 'Tekst lezen',
        javascript_tool: 'JavaScript uitvoeren',
        read_console_messages: 'Console lezen',
        read_network_requests: 'Netwerk lezen',
        resize_window: 'Venstergrootte',
        wait_for: 'Wachten op',
        extract_table: 'Tabel overnemen',
        highlight: 'Markeren',
        upload_file: 'Uploaden'
    },
    actions: {
        screenshot: 'Screenshot', left_click: 'Klikken', right_click: 'Rechtsklikken', middle_click: 'Middelklikken',
        double_click: 'Dubbelklikken', triple_click: 'Driemaal klikken', hover: 'Aanwijzen', left_click_drag: 'Slepen',
        type: 'Typen', key: 'Toets', scroll: 'Scrollen', scroll_to: 'Scrollen naar', zoom: 'Inzoomen', wait: 'Wachten'
    },
    computer: 'Computer',
    fullPageScreenshot: 'Screenshot van de hele pagina',
    screenshot: 'Screenshot',
    networkIdle: 'netwerk rustig',
    gone: (target) => `${target} weg`,
    thinking: 'Denkt na',
    thinkingGlimpse: (glimpse) => `Denkt na: ${glimpse}`,
    thought: 'Nagedacht',
    thoughtUnderSecond: 'Minder dan een seconde nagedacht',
    thoughtFor: (rounded) => `${rounded.replace('.', ',')} ${rounded === '1.0' ? 'seconde' : 'seconden'} nagedacht`,
    andMore: (shown, more) => `${shown} en nog ${more}`,
    failed: (line, count) => `${line} · ${count} mislukt`,
    count: (n) => `${n} ${n === 1 ? 'stap' : 'stappen'}`,
    input: 'Invoer',
    output: 'Uitvoer',
    open: (name) => `${name} openen`,
    zoomHint: 'Openen om in te zoomen',
    shotAlt: 'Screenshot die Nova van de pagina maakte',
    fullShotAlt: 'Screenshot van de hele pagina die Nova maakte',
    save: 'Opslaan'
};
