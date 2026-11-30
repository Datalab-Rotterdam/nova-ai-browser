# Text: English and Dutch

Every text a person reads comes from `t`, in the language from Settings › General › Language
(`system` follows the browser: Dutch for Dutch, English otherwise). Same setup as Nova AI Desktop.

```svelte
<script lang="ts">
    import { locale, t } from '$lib/i18n/index.svelte';
</script>

<h2>{t.settings.language.title}</h2>
<small>{t.steps.count(steps.length)}</small>
<time>{date.toLocaleDateString(locale())}</time>
```

- **Pages** (side panel, settings) import `index.svelte.ts`: the language is reactive state, so a
  switch updates the page at once. It is mirrored in localStorage (`nova-language`) for the first paint.
- **Plain modules** used by pages, tests and the service worker (`steps.ts`, `toolLabels.ts`,
  `chat.svelte.ts`, the agent loop) import `t` from `core.ts`.
- **The service worker** imports `service.ts` and calls `syncLocale()` before it shows text
  (menus, notifications, watch errors).
- **Injected page scripts** cannot import anything: they return codes (see `background/watchPage.ts`),
  which the service worker turns into text.
- **The manifest** (name, description, toolbar tooltip, shortcut) is in `public/_locales`.

## Adding text

Each area has one file here, exporting `en` and `nl: typeof en`. Add the key to both; a missing,
extra or differently shaped Dutch message fails `npm run typecheck`.

- **Values and plurals** are functions: ``count: (n: number) => `${n} ${n === 1 ? 'step' : 'steps'}` ``.
  Never build a sentence from pieces in markup; word order differs between the languages.
- **Read `t` when rendering**, in markup, `$derived` or a getter. A module-level constant stays in
  the language of the moment it ran.
- **Dates and numbers** use `locale()`: `toLocaleString(locale())`, `Intl.*(locale(), …)`.
- **Also translate** `aria-label`, `title`, `placeholder`, `alt`, notices and empty states.
- **Do not translate** what a model reads (system prompts, tool descriptions and results), stored
  values and setting ids, and names: Nova AI, Chrome Web Store, VS Code. The developer-only tool
  tester stays English.

## Dutch style

Informal and short: **je/jij**, never u. Buttons and menu items are infinitives (Opslaan, Nova
openen); titles use sentence case. Natural Dutch over a literal translation. Keep `…` and “ ”.
