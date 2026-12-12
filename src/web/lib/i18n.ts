import { useMemo, useSyncExternalStore } from 'react';
import { french } from './i18n-fr';

export type LanguageChoice = 'auto' | 'en' | 'fr';
export type Language = 'en' | 'fr';

export const languageOptions: ReadonlyArray<{ value: LanguageChoice; label: string }> = [
  { value: 'auto', label: 'Automatic' },
  { value: 'en', label: 'English' },
  { value: 'fr', label: 'Français' },
];

const storageKey = 'nod.language';
const dictionaries: Record<Language, Record<string, string>> = { en: {}, fr: french };

function browserLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : [navigator.language];
}

export function resolveLanguage(
  choice: LanguageChoice,
  languages: readonly string[] = browserLanguages(),
): Language {
  if (choice === 'en' || choice === 'fr') return choice;
  return languages.some((language) => language.toLowerCase().startsWith('fr')) ? 'fr' : 'en';
}

function storedChoice(): LanguageChoice {
  try {
    const value = localStorage.getItem(storageKey);
    if (value === 'auto' || value === 'en' || value === 'fr') return value;
  } catch {}
  return 'auto';
}

function applyDocumentLanguage(language: Language) {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
}

let choice = storedChoice();
let language = resolveLanguage(choice);
let snapshot = { choice, language };
const listeners = new Set<() => void>();

applyDocumentLanguage(language);

function publish(next: LanguageChoice) {
  choice = next;
  try {
    if (next === 'auto') localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, next);
  } catch {}
  language = resolveLanguage(next);
  snapshot = { choice, language };
  applyDocumentLanguage(language);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const readSnapshot = () => snapshot;

export function useLanguage() {
  return useSyncExternalStore(subscribe, readSnapshot, readSnapshot);
}

export function setLanguage(next: LanguageChoice) {
  publish(next);
}

function translateFor(
  target: Language,
  text: string,
  values?: Record<string, string | number>,
): string {
  const message = dictionaries[target][text] ?? text;
  if (!values) return message;
  return message.replace(/\{(\w+)\}/g, (match, name) =>
    name in values ? String(values[name]) : match,
  );
}

export function translate(text: string, values?: Record<string, string | number>): string {
  return translateFor(language, text, values);
}

export function useT() {
  const state = useLanguage();
  return useMemo(
    () => (text: string, values?: Record<string, string | number>) =>
      translateFor(state.language, text, values),
    [state.language],
  );
}
