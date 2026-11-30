/** The settings page: its shell, every section, shortcuts, the watchlist and other AI apps. */
const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAYS_NL = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];

export const en = {
    shell: {
        brand: 'Nova AI settings',
        settings: 'Settings',
        globalActions: 'Global actions',
        apiKey: 'Your API key',
        signedIn: 'Signed in',
        privacy: 'Privacy policy',
        signOut: 'Sign out'
    },
    pages: {
        general: { label: 'General', description: 'The model Nova uses, how it reads pages, the language and how you open it.' },
        shortcuts: { label: 'Shortcuts', description: 'Saved prompts you run with /name or on a schedule.' },
        watchlist: { label: 'Watchlist', description: 'Nova checks your watches about once an hour while your browser is open.' },
        permissions: { label: 'Permissions', description: 'Which websites Nova may use, and when it asks.' },
        agents: { label: 'Other AI apps', description: 'Let other apps use this browser through Nova.' },
        advanced: { label: 'Advanced', description: 'Scripts, limits, the server address and developer tools.' }
    },
    language: {
        title: 'Language',
        description: 'The language of Nova’s buttons and messages. Nova answers in the language you write in.',
        label: 'Language',
        system: 'Same as the browser',
        en: 'English',
        nl: 'Nederlands'
    },
    keyboard: {
        title: 'Keyboard shortcut',
        description: 'Opens and closes the Nova side panel in the current window.',
        label: 'Open / close side panel',
        none: 'No shortcut configured',
        configure: 'Configure'
    },
    model: {
        title: 'Model',
        description: 'The AI that runs Nova. You can also switch it under the message box.',
        label: 'Model',
        pick: 'Pick a model',
        noneLoaded: 'No models loaded',
        reload: 'Reload models',
        canSee: 'can see pages',
        noBrowser: 'cannot use the browser'
    },
    readOnly: {
        title: 'Mode',
        description: 'Ask mode lets Nova read pages and answer questions, but never click, type or change anything.',
        label: 'Read-only (Ask) mode'
    },
    vision: {
        title: 'Reading pages',
        description: 'How Nova looks at a page.',
        legend: 'How Nova looks at a page',
        auto: 'Automatic',
        autoHint: 'Screenshots when the model can see images, otherwise text.',
        on: 'Screenshots',
        onHint: 'Nova looks at the page like you do.',
        off: 'Text only',
        offHint: 'Nova reads the page text. Faster, but misses images and layout.'
    },
    websites: {
        title: 'Websites',
        description: 'Before Nova uses a website.'
    },
    rules: {
        title: 'Site rules',
        description: 'Stricter rules for specific websites. They apply on top of the setting above, even under Allow all.',
        empty: 'No rules yet. For example, make your bank read-only, or ask before every action on your work admin site.',
        ruleFor: (pattern: string) => `Rule for ${pattern}`,
        remove: 'Remove rule',
        removeFor: (pattern: string) => `Remove the rule for ${pattern}`,
        website: 'Website',
        placeholder: 'example.com, *.example.com or example.com/admin',
        rule: 'Rule',
        add: 'Add rule',
        invalid: 'Use a website like example.com, *.example.com or example.com/admin.',
        duplicate: 'There is already a rule for that website. Change it in the list.',
        scope: 'Rules for {pattern} cover the domain and its subdomains; the most specific rule wins.',
        behaviors: {
            'ask-actions': { label: 'Ask before acting', hint: 'Nova may read, but asks before every click, fill, upload or script.' },
            'read-only': { label: 'Read only', hint: 'Nova may open and read pages, never change them.' },
            block: { label: 'Block', hint: 'Nova never uses this site.' }
        } as Record<string, { label: string; hint: string }>
    },
    remembered: {
        title: 'Remembered websites',
        description: 'Websites you allowed or blocked for Nova.',
        empty: 'None yet. Pick “Always allow” when Nova asks, and the website shows up here.',
        allowed: 'Allowed',
        blocked: 'Blocked',
        forget: 'Forget: ask again next time',
        forgetLabel: (origin: string) => `Forget ${origin}`
    },
    advanced: {
        title: 'Advanced',
        scripts: 'Let Nova run scripts on pages',
        scriptsHint: 'Lets Nova do things clicking and typing cannot. Only turn this on if you trust the websites Nova visits.',
        cursor: 'Show Nova’s cursor in screenshots',
        steps: 'Steps per message',
        stepsHint: 'Nova pauses after this many actions. Say “continue” to let it go on.',
        server: 'Server address',
        serverHint: 'Only change this if your organization runs its own Nova server.',
        developer: 'Developer',
        developerHint: 'For working on Nova itself. Not part of the Chrome Web Store version.',
        toolTester: 'Show the tool tester in the side panel',
        toolTesterHint: 'Adds a button to the side panel for running browser tools by hand, without a model.'
    },
    agents: {
        title: 'Other AI apps',
        description: 'Let apps like Nova AI in VS Code, Claude Code or Codex drive this browser.',
        toggle: 'Let other AI apps use this browser',
        toggleHint: 'For example Nova AI in VS Code, Claude Code or Codex. Each app asks you once before it gets access.',
        status: {
            connected: 'Connected',
            connecting: 'Connecting…',
            'not-installed': 'Helper not installed',
            disconnected: 'Not connected',
            disabled: 'Off'
        } as Record<string, string>,
        host: (version: string) => ` · host ${version}`,
        reconnect: 'Reconnect',
        reconnectLabel: 'Reconnect to the helper',
        browserSays: 'Browser says:',
        apps: 'Apps',
        states: {
            always: 'Always allowed',
            session: 'Allowed until the browser closes',
            blocked: 'Blocked',
            denied: 'Denied until the browser closes'
        } as Record<string, string>,
        block: 'Block',
        blockLabel: (name: string) => `Block ${name}`,
        forget: 'Forget: ask again next time',
        forgetLabel: (name: string) => `Forget ${name}`,
        none: 'None yet. The first time an app wants to use the browser, Nova asks you.',
        install: 'Apps reach the browser through a small helper program. Nova AI for VS Code and the Nova CLI install it for you; to install it yourself, run this once in a terminal (needs Node.js 20+), restart the browser and press reconnect:',
        copyInstall: 'Copy install command',
        setUp: 'Set up another app',
        setUpHint: 'Nova AI uses this browser through the {skill} skill. Other apps can use the skill or connect over MCP:',
        skill: 'nova-browser skill for Claude Code and Codex (Nova apps install it themselves)',
        copyConfig: (label: string) => `Copy ${label} config`
    },
    shortcuts: {
        title: 'Shortcuts',
        description: 'Save a prompt, then run it by typing /name in the Nova panel, or on a schedule.',
        create: 'Create shortcut',
        edit: 'Edit shortcut',
        empty: 'No shortcuts yet. For example {example}: “Open nos.nl and summarize the top five stories”.',
        run: 'Run now',
        runLabel: (name: string) => `Run /${name} now`,
        editLabel: (name: string) => `Edit /${name}`,
        deleteLabel: (name: string) => `Delete /${name}`,
        name: 'Name',
        nameHint: 'Typed as /name in the panel.',
        prompt: 'Prompt',
        promptPlaceholder: 'What should Nova do?',
        start: 'Start from',
        startHint: 'Optional: a page Nova opens first.',
        schedule: 'Schedule',
        day: 'Day',
        time: 'Time',
        minute: 'Minute past the hour',
        scheduleHint: 'Scheduled runs open a small Nova window and ask for permissions as usual. They only run while the browser is open, and are skipped when Nova is busy.',
        kinds: { off: 'Not scheduled', hourly: 'Every hour', daily: 'Every day', weekly: 'Every week' } as Record<string, string>,
        days: DAYS_EN,
        describe: {
            hourly: (minute: string) => `Every hour at :${minute}`,
            daily: (time: string) => `Every day at ${time}`,
            weekly: (day: string, time: string) => `Every ${day} at ${time}`
        },
        problems: {
            name: 'Give it a short name with letters, digits and dashes, like daily-news.',
            taken: (name: string) => `There is already a shortcut called /${name}.`,
            prompt: 'Write what Nova should do.',
            start: 'The start page must be a web address starting with http:// or https://.',
            time: 'Pick a time for the schedule.'
        },
        notifications: 'Notifications',
        notificationsHint: 'Get notified when a scheduled task is done.',
        notify: 'Task completion notifications'
    },
    watchlist: {
        loadFailed: 'Nova could not load the watchlist.',
        updateFailed: 'Nova could not update this watch. Try again.',
        saveFailed: 'Nova could not save your notification preference.',
        notify: 'Notify me when watched content changes',
        emptyTitle: 'No pages watched yet',
        emptyText: 'Right-click a web page and choose Watch this page to track its main content. To track a specific value, select it first and choose Watch selected text.',
        openSource: 'Open source page',
        watchingPage: 'Watching page content',
        watchingText: 'Watching selected text',
        lastChecked: 'Last checked',
        waiting: 'Waiting for first check',
        history: (count: number) => `Change history (${count})`,
        added: 'Added',
        removed: 'Removed',
        more: (count: number) => `${count} more`,
        from: 'From',
        to: 'To',
        check: 'Check now',
        remove: 'Remove watch'
    }
};

export const nl: typeof en = {
    shell: {
        brand: 'Instellingen van Nova AI',
        settings: 'Instellingen',
        globalActions: 'Algemene acties',
        apiKey: 'Je API-sleutel',
        signedIn: 'Ingelogd',
        privacy: 'Privacybeleid',
        signOut: 'Uitloggen'
    },
    pages: {
        general: { label: 'Algemeen', description: 'Het model dat Nova gebruikt, hoe het pagina’s leest, de taal en hoe je het opent.' },
        shortcuts: { label: 'Snelkoppelingen', description: 'Opgeslagen prompts die je met /naam of volgens een schema uitvoert.' },
        watchlist: { label: 'Volglijst', description: 'Nova controleert je volglijst ongeveer elk uur zolang je browser open is.' },
        permissions: { label: 'Toestemming', description: 'Welke websites Nova mag gebruiken, en wanneer het dat vraagt.' },
        agents: { label: 'Andere AI-apps', description: 'Laat andere apps deze browser gebruiken via Nova.' },
        advanced: { label: 'Geavanceerd', description: 'Scripts, limieten, het serveradres en ontwikkeltools.' }
    },
    language: {
        title: 'Taal',
        description: 'De taal van de knoppen en meldingen van Nova. Nova antwoordt in de taal waarin je schrijft.',
        label: 'Taal',
        system: 'Zelfde als de browser',
        en: 'English',
        nl: 'Nederlands'
    },
    keyboard: {
        title: 'Sneltoets',
        description: 'Opent en sluit het zijpaneel van Nova in het huidige venster.',
        label: 'Zijpaneel openen / sluiten',
        none: 'Geen sneltoets ingesteld',
        configure: 'Instellen'
    },
    model: {
        title: 'Model',
        description: 'De AI achter Nova. Je kunt hem ook onder het berichtvak wisselen.',
        label: 'Model',
        pick: 'Kies een model',
        noneLoaded: 'Geen modellen geladen',
        reload: 'Modellen opnieuw laden',
        canSee: 'kan pagina’s zien',
        noBrowser: 'kan de browser niet gebruiken'
    },
    readOnly: {
        title: 'Modus',
        description: 'In vraagmodus leest Nova pagina’s en beantwoordt het vragen, maar klikt, typt of verandert het nooit iets.',
        label: 'Alleen lezen (vraagmodus)'
    },
    vision: {
        title: 'Pagina’s lezen',
        description: 'Hoe Nova naar een pagina kijkt.',
        legend: 'Hoe Nova naar een pagina kijkt',
        auto: 'Automatisch',
        autoHint: 'Screenshots als het model afbeeldingen kan zien, anders tekst.',
        on: 'Screenshots',
        onHint: 'Nova bekijkt de pagina zoals jij.',
        off: 'Alleen tekst',
        offHint: 'Nova leest de tekst van de pagina. Sneller, maar mist afbeeldingen en opmaak.'
    },
    websites: {
        title: 'Websites',
        description: 'Voordat Nova een website gebruikt.'
    },
    rules: {
        title: 'Siteregels',
        description: 'Strengere regels voor bepaalde websites. Ze gelden bovenop de instelling hierboven, ook bij Alles toestaan.',
        empty: 'Nog geen regels. Maak bijvoorbeeld je bank alleen-lezen, of laat Nova het vragen voor elke actie op de beheersite van je werk.',
        ruleFor: (pattern) => `Regel voor ${pattern}`,
        remove: 'Regel verwijderen',
        removeFor: (pattern) => `De regel voor ${pattern} verwijderen`,
        website: 'Website',
        placeholder: 'voorbeeld.nl, *.voorbeeld.nl of voorbeeld.nl/beheer',
        rule: 'Regel',
        add: 'Regel toevoegen',
        invalid: 'Gebruik een website zoals voorbeeld.nl, *.voorbeeld.nl of voorbeeld.nl/beheer.',
        duplicate: 'Er is al een regel voor die website. Pas hem aan in de lijst.',
        scope: 'Regels voor {pattern} gelden voor het domein en zijn subdomeinen; de meest specifieke regel wint.',
        behaviors: {
            'ask-actions': { label: 'Vragen voor acties', hint: 'Nova mag lezen, maar vraagt het voor elke klik, invulactie, upload of script.' },
            'read-only': { label: 'Alleen lezen', hint: 'Nova mag pagina’s openen en lezen, maar nooit veranderen.' },
            block: { label: 'Blokkeren', hint: 'Nova gebruikt deze site nooit.' }
        }
    },
    remembered: {
        title: 'Onthouden websites',
        description: 'Websites die je voor Nova hebt toegestaan of geblokkeerd.',
        empty: 'Nog geen. Kies “Altijd toestaan” als Nova het vraagt, dan verschijnt de website hier.',
        allowed: 'Toegestaan',
        blocked: 'Geblokkeerd',
        forget: 'Vergeten: volgende keer opnieuw vragen',
        forgetLabel: (origin) => `${origin} vergeten`
    },
    advanced: {
        title: 'Geavanceerd',
        scripts: 'Nova scripts laten uitvoeren op pagina’s',
        scriptsHint: 'Hiermee kan Nova dingen doen die met klikken en typen niet lukken. Zet dit alleen aan als je de websites vertrouwt die Nova bezoekt.',
        cursor: 'De cursor van Nova tonen in screenshots',
        steps: 'Stappen per bericht',
        stepsHint: 'Nova pauzeert na zoveel acties. Zeg “ga door” om het verder te laten gaan.',
        server: 'Serveradres',
        serverHint: 'Verander dit alleen als je organisatie een eigen Nova-server heeft.',
        developer: 'Ontwikkelaar',
        developerHint: 'Om aan Nova zelf te werken. Zit niet in de versie uit de Chrome Web Store.',
        toolTester: 'De tooltester tonen in het zijpaneel',
        toolTesterHint: 'Voegt een knop toe aan het zijpaneel om browsertools met de hand uit te voeren, zonder model.'
    },
    agents: {
        title: 'Andere AI-apps',
        description: 'Laat apps zoals Nova AI in VS Code, Claude Code of Codex deze browser besturen.',
        toggle: 'Andere AI-apps deze browser laten gebruiken',
        toggleHint: 'Bijvoorbeeld Nova AI in VS Code, Claude Code of Codex. Elke app vraagt het je één keer voordat hij toegang krijgt.',
        status: {
            connected: 'Verbonden',
            connecting: 'Verbinden…',
            'not-installed': 'Hulpprogramma niet geïnstalleerd',
            disconnected: 'Niet verbonden',
            disabled: 'Uit'
        },
        host: (version) => ` · host ${version}`,
        reconnect: 'Opnieuw verbinden',
        reconnectLabel: 'Opnieuw verbinden met het hulpprogramma',
        browserSays: 'De browser meldt:',
        apps: 'Apps',
        states: {
            always: 'Altijd toegestaan',
            session: 'Toegestaan tot de browser sluit',
            blocked: 'Geblokkeerd',
            denied: 'Geweigerd tot de browser sluit'
        },
        block: 'Blokkeren',
        blockLabel: (name) => `${name} blokkeren`,
        forget: 'Vergeten: volgende keer opnieuw vragen',
        forgetLabel: (name) => `${name} vergeten`,
        none: 'Nog geen. De eerste keer dat een app de browser wil gebruiken, vraagt Nova het je.',
        install: 'Apps bereiken de browser via een klein hulpprogramma. Nova AI voor VS Code en de Nova CLI installeren het voor je; wil je het zelf installeren, voer dit dan één keer uit in een terminal (Node.js 20+ nodig), herstart de browser en kies opnieuw verbinden:',
        copyInstall: 'Installatieopdracht kopiëren',
        setUp: 'Een andere app instellen',
        setUpHint: 'Nova AI gebruikt deze browser via de skill {skill}. Andere apps kunnen de skill gebruiken of via MCP verbinden:',
        skill: 'nova-browser-skill voor Claude Code en Codex (Nova-apps installeren hem zelf)',
        copyConfig: (label) => `Configuratie voor ${label} kopiëren`
    },
    shortcuts: {
        title: 'Snelkoppelingen',
        description: 'Sla een prompt op en voer hem uit door /naam te typen in het paneel van Nova, of volgens een schema.',
        create: 'Snelkoppeling maken',
        edit: 'Snelkoppeling bewerken',
        empty: 'Nog geen snelkoppelingen. Bijvoorbeeld {example}: “Open nos.nl en vat de vijf belangrijkste berichten samen”.',
        run: 'Nu uitvoeren',
        runLabel: (name) => `/${name} nu uitvoeren`,
        editLabel: (name) => `/${name} bewerken`,
        deleteLabel: (name) => `/${name} verwijderen`,
        name: 'Naam',
        nameHint: 'Typ je als /naam in het paneel.',
        prompt: 'Prompt',
        promptPlaceholder: 'Wat moet Nova doen?',
        start: 'Beginnen op',
        startHint: 'Optioneel: een pagina die Nova eerst opent.',
        schedule: 'Schema',
        day: 'Dag',
        time: 'Tijd',
        minute: 'Minuut na het hele uur',
        scheduleHint: 'Geplande taken openen een klein venster van Nova en vragen zoals altijd om toestemming. Ze draaien alleen als de browser open is, en worden overgeslagen als Nova bezig is.',
        kinds: { off: 'Niet gepland', hourly: 'Elk uur', daily: 'Elke dag', weekly: 'Elke week' },
        days: DAYS_NL,
        describe: {
            hourly: (minute) => `Elk uur om :${minute}`,
            daily: (time) => `Elke dag om ${time}`,
            weekly: (day, time) => `Elke ${day} om ${time}`
        },
        problems: {
            name: 'Geef hem een korte naam met letters, cijfers en streepjes, zoals dagelijks-nieuws.',
            taken: (name) => `Er is al een snelkoppeling met de naam /${name}.`,
            prompt: 'Schrijf wat Nova moet doen.',
            start: 'De beginpagina moet een webadres zijn dat begint met http:// of https://.',
            time: 'Kies een tijd voor het schema.'
        },
        notifications: 'Meldingen',
        notificationsHint: 'Krijg een melding als een geplande taak klaar is.',
        notify: 'Meldingen als een taak klaar is'
    },
    watchlist: {
        loadFailed: 'Nova kon de volglijst niet laden.',
        updateFailed: 'Nova kon dit item niet bijwerken. Probeer het opnieuw.',
        saveFailed: 'Nova kon je meldingsvoorkeur niet opslaan.',
        notify: 'Geef een melding als gevolgde inhoud verandert',
        emptyTitle: 'Je volgt nog geen pagina’s',
        emptyText: 'Klik met rechts op een webpagina en kies Deze pagina volgen om de hoofdinhoud te volgen. Wil je één waarde volgen, selecteer die dan eerst en kies Geselecteerde tekst volgen.',
        openSource: 'Bronpagina openen',
        watchingPage: 'Volgt de inhoud van de pagina',
        watchingText: 'Volgt geselecteerde tekst',
        lastChecked: 'Laatst gecontroleerd',
        waiting: 'Wacht op de eerste controle',
        history: (count) => `Wijzigingen (${count})`,
        added: 'Toegevoegd',
        removed: 'Verwijderd',
        more: (count) => `nog ${count}`,
        from: 'Van',
        to: 'Naar',
        check: 'Nu controleren',
        remove: 'Niet meer volgen'
    }
};
