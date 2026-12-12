/** Getting started: the side panel's welcome and API key screens, and the first-run page in Settings. */
export const en = {
    welcome: {
        title: 'Let Nova use your browser',
        lead: 'It reads pages, clicks and types while you watch.',
        features: {
            cursor: 'See every step: Nova’s cursor moves over the page',
            group: 'Works only in the “Nova” tab group you give it',
            asks: 'Asks before using a new site; stop it any time',
            apps: 'Also usable from VS Code and other agents'
        },
        connect: 'Connect Nova AI',
        docs: 'Read the documentation'
    },
    connect: {
        title: 'Connect Nova AI',
        lead: 'Sign in with your Nova account, or use an API key with the {read} and {call} scopes.',
        signIn: 'Sign in with Nova',
        signingIn: 'Signing in…',
        signInText: 'Sign in on Nova’s page; your organization decides which models you can use.',
        orKey: 'Or use an API key',
        createTitle: 'Create a key',
        createText: 'Make one on the Nova platform; the scopes are filled in for you.',
        create: 'Create API key',
        pasteTitle: 'Paste the key',
        pasteText: 'Stored only in this browser profile and sent only to the Nova API.',
        show: 'Show key',
        hide: 'Hide key',
        connect: 'Connect',
        connecting: 'Connecting…',
        docs: 'Nova AI documentation'
    },
    setup: {
        title: 'Welcome to Nova AI',
        lead: 'Three steps and Nova is working for you in your browser.',
        openTitle: 'Open the side panel',
        openText: (shortcut: string | undefined) =>
            `Press ${shortcut ? `<kbd>${shortcut}</kbd>` : 'the toolbar icon'} or use the button. Press it again to close.`,
        openHere: 'Open Nova here',
        signInTitle: 'Sign in',
        signInText: 'Sign in with your Nova account in the side panel.',
        tabTitle: 'Pick a page to work on',
        tabText: 'Nova works on the tab you are looking at, in its own “Nova” tab group. To keep a tab private, choose “No tab” under Access, behind the + in the message box; “No browser” is just chatting.',
        done: ' (done)',
        control: '<strong>You stay in control.</strong> Nova asks before it uses a website for the first time and before anything it cannot undo, and Stop always works. Select text on a page and right-click, or type <kbd>nova</kbd> in the address bar, to ask about it.',
        gotIt: 'Got it',
        skip: 'Skip for now'
    },
    signIn: {
        title: 'Sign in to Nova',
        lead: 'Open the Nova side panel and sign in. Your settings show up here afterwards.',
        watchlist: 'Open watchlist',
        open: 'Open Nova'
    }
};

export const nl: typeof en = {
    welcome: {
        title: 'Laat Nova je browser gebruiken',
        lead: 'Nova leest pagina’s, klikt en typt terwijl jij meekijkt.',
        features: {
            cursor: 'Zie elke stap: de cursor van Nova beweegt over de pagina',
            group: 'Werkt alleen in de tabgroep “Nova” die je het geeft',
            asks: 'Vraagt het eerst voordat het een nieuwe site gebruikt; je kunt altijd stoppen',
            apps: 'Ook te gebruiken vanuit VS Code en andere agents'
        },
        connect: 'Nova AI verbinden',
        docs: 'Documentatie lezen'
    },
    connect: {
        title: 'Nova AI verbinden',
        lead: 'Log in met je Nova-account, of gebruik een API-sleutel met de scopes {read} en {call}.',
        signIn: 'Inloggen met Nova',
        signingIn: 'Inloggen…',
        signInText: 'Log in op de pagina van Nova; je organisatie bepaalt welke modellen je kunt gebruiken.',
        orKey: 'Of gebruik een API-sleutel',
        createTitle: 'Maak een sleutel',
        createText: 'Maak er een op het Nova-platform; de scopes staan al voor je ingevuld.',
        create: 'API-sleutel maken',
        pasteTitle: 'Plak de sleutel',
        pasteText: 'Alleen bewaard in dit browserprofiel en alleen naar de Nova API gestuurd.',
        show: 'Sleutel tonen',
        hide: 'Sleutel verbergen',
        connect: 'Verbinden',
        connecting: 'Verbinden…',
        docs: 'Documentatie van Nova AI'
    },
    setup: {
        title: 'Welkom bij Nova AI',
        lead: 'Drie stappen en Nova werkt voor je in je browser.',
        openTitle: 'Open het zijpaneel',
        openText: (shortcut) =>
            `Druk op ${shortcut ? `<kbd>${shortcut}</kbd>` : 'het icoon in de werkbalk'} of gebruik de knop. Druk nog een keer om te sluiten.`,
        openHere: 'Nova hier openen',
        signInTitle: 'Inloggen',
        signInText: 'Log in met je Nova-account in het zijpaneel.',
        tabTitle: 'Kies een pagina om aan te werken',
        tabText: 'Nova werkt op de tab die je bekijkt, in een eigen tabgroep “Nova”. Wil je een tab privé houden, kies dan “Geen tab” bij Toegang, achter de + in het berichtvak; “Geen browser” is gewoon chatten.',
        done: ' (klaar)',
        control: '<strong>Jij houdt de controle.</strong> Nova vraagt het eerst voordat het een website voor het eerst gebruikt en voordat het iets doet dat niet ongedaan kan, en Stoppen werkt altijd. Selecteer tekst op een pagina en klik met rechts, of typ <kbd>nova</kbd> in de adresbalk, om ernaar te vragen.',
        gotIt: 'Begrepen',
        skip: 'Nu overslaan'
    },
    signIn: {
        title: 'Log in bij Nova',
        lead: 'Open het zijpaneel van Nova en log in. Daarna verschijnen je instellingen hier.',
        watchlist: 'Volglijst openen',
        open: 'Nova openen'
    }
};
