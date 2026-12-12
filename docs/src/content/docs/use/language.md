---
title: Language
description: Choose the interface language, which parts are translated, and how to add translations.
sidebar:
  order: 9
---

Nod's interface is in English by default. **Settings → General → Language** switches it to French, or follows the browser.

## Choose a language

| Choice        | What it does                                                       |
| ------------- | ------------------------------------------------------------------ |
| **Automatic** | Uses French when the browser's preferred languages include French. |
| **English**   | Always shows English.                                              |
| **Français**  | Always shows French.                                               |

The choice belongs to the browser you make it in. Nod stores it in that browser's local storage under `nod.language` and updates the page's `lang` attribute, so screen readers, spell checkers and hyphenation follow it. Another browser or a cleared site data returns to Automatic.

## What French covers

French covers the interface surfaces translated so far. Anything not translated yet stays in English, and a partly translated screen mixes both languages rather than showing empty text. Dates, times and numbers keep following the **Region** and **Clock** settings of the same page; the interface language does not change them.

## Add or fix a translation

Translations live in `src/web/lib/i18n-fr*.ts`. Each entry maps the exact English text shown in the interface to its French text:

```ts
export const frenchSettings: Record<string, string> = {
  'Date & time': 'Date et heure',
};
```

Components read a translation through the hook, with the English text as the key:

```tsx
const t = useT();
return <h3>{t('Date & time')}</h3>;
```

Use `{name}` for values you pass in, such as `t('Delete {name}?', { name })`. Keep the English key exactly as the interface shows it. A missing key falls back to that English text, so a partial dictionary never breaks a screen.
