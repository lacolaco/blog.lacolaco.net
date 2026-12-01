// 検索の索引の文書と検索結果の型と検証。ブラウザ (検索ダイアログ) と Worker も読み込むため、ビルド専用の依存を持ち込まない。
import { isPostLocale, type Locale } from '../post/locale.ts';

export const SEARCH_INDEX_PATH = 'dist/client/search-docs.json';

type SearchFields = {
  slug: string;
  title: string;
  date: string;
  channels: string[];
};

export type IndexDoc = SearchFields & { locale: Locale; body: string };

export type HighlightRange = [start: number, end: number];
export type SearchHit = SearchFields & { snippet: string; highlights: HighlightRange[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasSearchFields(value: unknown): value is SearchFields & Record<string, unknown> {
  return (
    isRecord(value) &&
    typeof value.slug === 'string' &&
    typeof value.title === 'string' &&
    typeof value.date === 'string' &&
    Array.isArray(value.channels) &&
    value.channels.every((channel: unknown) => typeof channel === 'string')
  );
}

// DOM 側が検査なしで slice できるよう、UTF-16 の範囲を昇順かつ重なりなしに制限する。
function isHighlights(value: unknown, length: number): value is HighlightRange[] {
  if (!Array.isArray(value)) return false;
  const ranges: unknown[] = value;
  let last = 0;
  for (const range of ranges) {
    if (!Array.isArray(range) || range.length !== 2) return false;
    const pair: unknown[] = range;
    const [start, end] = pair;
    if (typeof start !== 'number' || typeof end !== 'number') return false;
    if (!Number.isInteger(start) || !Number.isInteger(end)) return false;
    if (start < last || end <= start || end > length) return false;
    last = end;
  }
  return true;
}

export function isIndexDocs(value: unknown): value is IndexDoc[] {
  return (
    Array.isArray(value) &&
    value.every((doc: unknown) => hasSearchFields(doc) && isPostLocale(doc.locale) && typeof doc.body === 'string')
  );
}

export function isSearchHits(value: unknown): value is SearchHit[] {
  return (
    Array.isArray(value) &&
    value.every(
      (hit: unknown) =>
        hasSearchFields(hit) && typeof hit.snippet === 'string' && isHighlights(hit.highlights, hit.snippet.length),
    )
  );
}
