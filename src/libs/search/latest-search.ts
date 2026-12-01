import { isSearchHits, type SearchHit } from './document';

export type SearchOutcome = { status: 'ok'; hits: SearchHit[] } | { status: 'stale' } | { status: 'error' };

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/**
 * 最新の要求だけを有効にする検索。新しい要求で古い要求を中断し、
 * 中断が間に合わず遅れて届いた古い応答も番号で見分けて stale にする。
 * 失敗 (HTTP エラー・通信失敗・形の違う応答) は error で返し、0 件とは区別する。
 */
export function createLatestSearch(fetcher: Fetcher = (url, init) => fetch(url, init)) {
  let seq = 0;
  let controller: AbortController | undefined;

  const search = async (url: string): Promise<SearchOutcome> => {
    controller?.abort();
    const mine = ++seq;
    const ctrl = new AbortController();
    controller = ctrl;
    try {
      const res = await fetcher(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
      if (!res.ok) return mine === seq ? { status: 'error' } : { status: 'stale' };
      const body: unknown = await res.json();
      // 応答を待つ間に次の要求が出ていたら、中断の成否によらず捨てる
      if (mine !== seq) return { status: 'stale' };
      if (!isSearchHits(body)) return { status: 'error' };
      return { status: 'ok', hits: body };
    } catch {
      return mine === seq && !ctrl.signal.aborted ? { status: 'error' } : { status: 'stale' };
    }
  };

  /** 進行中の要求を中断し、その応答を捨てる (モーダルを閉じたときや入力が空になったとき) */
  search.cancel = () => {
    seq++;
    controller?.abort();
  };

  return search;
}
