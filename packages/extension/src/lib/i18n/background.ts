/** Text from the service worker (menus, notifications, watch errors) and the permission window. */
export const en = {
    menus: {
        askSelection: 'Ask Nova about “%s”',
        summarizePage: 'Summarize this page with Nova',
        askLink: 'Ask Nova about this link',
        watchSelection: 'Watch selected text',
        watchPage: 'Watch this page'
    },
    prompts: {
        selection: (page: string | undefined, text: string) => `About this text from ${page ?? 'the page'}:\n\n"${text}"\n\n`,
        page: 'Summarize this page in five bullet points.',
        link: (url: string | undefined) => `Open ${url ?? 'this link'} and tell me what it is about.`
    },
    omnibox: 'Ask Nova: %s',
    taskDone: (name: string) => `Nova finished /${name}`,
    taskDoneDefault: 'The task is done.',
    watch: {
        blocked: 'This website is blocked in Nova’s Permissions settings.',
        unreadable: 'Nova could not read the page.',
        saveFailed: 'Nova could not save this watch. Try again.',
        noWindow: 'Open a regular browser window to check this watch.',
        openFailed: 'Nova could not open the source page.',
        slow: 'The source page took too long to load.',
        redirected: 'The page redirected. Open the source page to check whether you need to sign in.',
        contentUnreadable: 'Nova could not read the watched content.',
        checkFailed: 'Nova could not check the source page.',
        updateFailed: 'Nova could not update this watch. Try again.',
        menuOnly: 'Use the right-click menu in the main web page to start a watch.',
        incognito: 'Open the page in a regular browser window to start a watch.',
        selectVisible: 'Select visible text in the main page to start a text watch.',
        'not-found': 'The selected text could not be found on the current page. Try selecting it again.',
        'too-large': 'This page has too much text to watch as a whole. Try watching selected text.',
        empty: 'Nova could not find visible page content to watch.',
        'too-long': 'Select up to 500 characters to watch.',
        'not-single': 'Select a single value or a short line of text to watch.',
        'no-selector': 'Nova could not identify this text reliably. Try selecting a different part of the page.',
        added: (text: string) => `Added ${text}`,
        removed: (text: string) => `Removed ${text}`
    },
    handoff: {
        title: (from: string) => `${from} hands Nova a task`,
        explain: 'Nova carries it out in the side panel, and you go on there. It asks before each new site, as always.',
        continue: 'Continue in Nova',
        later: 'Not now',
        /** What the panel's chat starts with. */
        prompt: (from: string, task: string, context?: string) =>
            `Task from ${from}:\n\n${task}${context ? `\n\nThe conversation so far in ${from}:\n\n${context}` : ''}\n\nWhen you name particular listings or products, give each one's link.`,
        busy: (from: string) => `${from} handed over a task: Nova starts it when this is done.`
    },
    permission: {
        someAgent: 'An agent',
        agentTitle: (agent: string) => `${agent} wants to use your browser`,
        agentExplain: 'It can then open tabs in the Nova group and read and use pages there. Each new site still needs your OK, and Stop on the page always works.',
        firstRequest: (summary: string) => `First request: ${summary}`,
        agentDuration: '“Allow” lasts until the browser closes.',
        upload: (agent: string, files: number) => `${agent ? `${agent}: upload` : 'Upload'} ${files === 1 ? 'this file' : `${files} files`} to `,
        uploadExplain: 'The site gets a copy. Only allow files you meant to send.',
        uploadDuration: 'Nova asks again for every upload.',
        uploadTitle: (origin: string) => `Upload to ${origin}?`,
        action: (agent: string) => (agent ? `${agent}: allow this on ` : 'Allow this on '),
        actionExplain: 'This may not be possible to undo, such as paying, sending or deleting.',
        actionDuration: 'Nova asks again every time.',
        actionTitle: (origin: string) => `Confirm action on ${origin}`,
        site: (agent: string) => (agent ? `${agent}: let Nova use ` : 'Let Nova use '),
        siteExplain: (agent: string) => (agent ? `${agent} wants Nova to:` : 'Nova wants to:'),
        siteDuration: '“Allow” lasts until the agent is done.',
        siteTitle: (origin: string) => `Allow Nova on ${origin}?`
    }
};

export const nl: typeof en = {
    menus: {
        askSelection: 'Nova vragen over “%s”',
        summarizePage: 'Deze pagina samenvatten met Nova',
        askLink: 'Nova vragen over deze link',
        watchSelection: 'Geselecteerde tekst volgen',
        watchPage: 'Deze pagina volgen'
    },
    prompts: {
        selection: (page, text) => `Over deze tekst van ${page ?? 'de pagina'}:\n\n"${text}"\n\n`,
        page: 'Vat deze pagina samen in vijf punten.',
        link: (url) => `Open ${url ?? 'deze link'} en vertel me waar het over gaat.`
    },
    omnibox: 'Vraag Nova: %s',
    taskDone: (name) => `Nova is klaar met /${name}`,
    taskDoneDefault: 'De taak is klaar.',
    watch: {
        blocked: 'Deze website is geblokkeerd in de toestemmingsinstellingen van Nova.',
        unreadable: 'Nova kon de pagina niet lezen.',
        saveFailed: 'Nova kon dit niet volgen. Probeer het opnieuw.',
        noWindow: 'Open een gewoon browservenster om dit te controleren.',
        openFailed: 'Nova kon de bronpagina niet openen.',
        slow: 'Het laden van de bronpagina duurde te lang.',
        redirected: 'De pagina stuurde je door. Open de bronpagina om te zien of je moet inloggen.',
        contentUnreadable: 'Nova kon de gevolgde inhoud niet lezen.',
        checkFailed: 'Nova kon de bronpagina niet controleren.',
        updateFailed: 'Nova kon dit item niet bijwerken. Probeer het opnieuw.',
        menuOnly: 'Gebruik het rechtsklikmenu op de webpagina zelf om iets te volgen.',
        incognito: 'Open de pagina in een gewoon browservenster om iets te volgen.',
        selectVisible: 'Selecteer zichtbare tekst op de pagina om tekst te volgen.',
        'not-found': 'De geselecteerde tekst staat niet op de huidige pagina. Selecteer hem opnieuw.',
        'too-large': 'Deze pagina heeft te veel tekst om in zijn geheel te volgen. Volg liever geselecteerde tekst.',
        empty: 'Nova vond geen zichtbare inhoud om te volgen.',
        'too-long': 'Selecteer maximaal 500 tekens om te volgen.',
        'not-single': 'Selecteer één waarde of een korte regel tekst om te volgen.',
        'no-selector': 'Nova kan deze tekst niet betrouwbaar terugvinden. Selecteer een ander deel van de pagina.',
        added: (text) => `Toegevoegd: ${text}`,
        removed: (text) => `Verwijderd: ${text}`
    },
    handoff: {
        title: (from) => `${from} geeft Nova een taak`,
        explain: 'Nova voert hem uit in het zijpaneel, en jij gaat daar verder. Nova vraagt zoals altijd toestemming voor elke nieuwe site.',
        continue: 'Verder in Nova',
        later: 'Niet nu',
        prompt: (from, task, context) =>
            `Taak van ${from}:\n\n${task}${context ? `\n\nHet gesprek tot nu toe in ${from}:\n\n${context}` : ''}\n\nNoem je bepaalde advertenties of producten, geef dan bij elk de link.`,
        busy: (from) => `${from} gaf een taak door: Nova begint eraan als dit klaar is.`
    },
    permission: {
        someAgent: 'Een agent',
        agentTitle: (agent) => `${agent} wil je browser gebruiken`,
        agentExplain: 'Het kan dan tabs openen in de groep Nova en daar pagina’s lezen en gebruiken. Elke nieuwe site vraagt nog steeds je toestemming, en Stoppen op de pagina werkt altijd.',
        firstRequest: (summary) => `Eerste verzoek: ${summary}`,
        agentDuration: '“Toestaan” geldt tot de browser sluit.',
        upload: (agent, files) => `${agent ? `${agent}: ` : ''}${files === 1 ? 'Dit bestand' : `${files} bestanden`} uploaden naar `,
        uploadExplain: 'De site krijgt een kopie. Sta alleen bestanden toe die je wilde versturen.',
        uploadDuration: 'Nova vraagt het bij elke upload opnieuw.',
        uploadTitle: (origin) => `Uploaden naar ${origin}?`,
        action: (agent) => (agent ? `${agent}: dit toestaan op ` : 'Dit toestaan op '),
        actionExplain: 'Dit kan misschien niet ongedaan worden gemaakt, zoals betalen, versturen of verwijderen.',
        actionDuration: 'Nova vraagt het elke keer opnieuw.',
        actionTitle: (origin) => `Actie op ${origin} bevestigen`,
        site: (agent) => (agent ? `${agent}: Nova laten gebruiken: ` : 'Nova laten gebruiken: '),
        siteExplain: (agent) => (agent ? `${agent} wil dat Nova:` : 'Nova wil:'),
        siteDuration: '“Toestaan” geldt tot de agent klaar is.',
        siteTitle: (origin) => `Nova toestaan op ${origin}?`
    }
};
