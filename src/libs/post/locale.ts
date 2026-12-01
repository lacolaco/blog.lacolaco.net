export const POST_LOCALES = ['ja', 'en'] as const;
export type Locale = (typeof POST_LOCALES)[number];

export function isPostLocale(value: unknown): value is Locale {
  return POST_LOCALES.some((locale) => locale === value);
}
