import { z } from 'astro/zod';
import { Channels, Tags } from '../post/schema';

export const CMS_BASE_URL = 'https://cms.lacolaco.dev';

// 応答の無い CMS でビルドが CI のジョブのタイムアウトまで止まらないようにする上限
const DEFAULT_TIMEOUT_MS = 60_000;

const CmsMedia = z.object({
  block_id: z.string(),
  bytes: z.number(),
  content_type: z.string(),
  key: z.string(),
  kind: z.enum(['image', 'video']),
  url: z.url(),
  // CMS 側で寸法が分かった画像だけに付く
  width: z.number().optional(),
  height: z.number().optional(),
});
export type CmsMedia = z.infer<typeof CmsMedia>;

// frontmatter の中身はコレクションのスキーマが検証する。ここでは振り分けに使う locale だけを見る
const CmsFrontmatter = z.object({ locale: z.enum(['ja', 'en']) }).passthrough();

const CmsPostContent = z.object({
  article_id: z.string(),
  revision: z.number(),
  frontmatter: CmsFrontmatter,
  markdown: z.string(),
  media: z.array(CmsMedia),
});

const CmsPost = CmsPostContent.extend({
  // ja の記事に対して Notion に置かれた、手書きの英語版のページ
  english: CmsPostContent.nullable(),
  translation: z
    .object({
      source_hash: z.string(),
      frontmatter: CmsFrontmatter,
      markdown: z.string(),
    })
    .nullable(),
});
export type CmsPost = z.infer<typeof CmsPost>;

const PostsResponse = z.object({ posts: z.array(CmsPost) });
const PropertiesResponse = z.object({ tags: Tags, channels: Channels });
export type CmsProperties = z.infer<typeof PropertiesResponse>;

interface CmsClientOptions {
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
}

export function createCmsClient({
  fetch: fetchImpl = fetch,
  env = process.env,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: CmsClientOptions = {}) {
  function authHeaders(): Record<string, string> {
    const id = env.CMS_ACCESS_CLIENT_ID;
    const secret = env.CMS_ACCESS_CLIENT_SECRET;
    // ローカル開発は WARP の端末認証で通るので、トークンなしで送る
    if (!id && !secret) return {};
    if (!id || !secret) {
      throw new Error('CMS_ACCESS_CLIENT_ID と CMS_ACCESS_CLIENT_SECRET は両方設定するか、両方未設定にする必要がある');
    }
    return { 'CF-Access-Client-Id': id, 'CF-Access-Client-Secret': secret };
  }

  async function get<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const url = `${CMS_BASE_URL}${path}`;
    // 上限の時間は応答の本文を読み終えるまでにかかる。本文の読み込み中に切れても同じメッセージにする
    const reportTimeout = (error: unknown): never => {
      if (error instanceof DOMException && error.name === 'TimeoutError') {
        throw new Error(`CMS Content API の取得が ${timeoutMs / 1000} 秒以内に終わらなかった: GET ${url}`);
      }
      throw error;
    };
    // 認証なしの要求は Access のログインへ 302 される。追従させず、非 200 としてビルドを止める
    const response = await fetchImpl(url, {
      headers: authHeaders(),
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    }).catch(reportTimeout);
    if (response.status !== 200) {
      const hint =
        response.status === 302 || response.status === 401 || response.status === 403
          ? ' Cloudflare Access に拒否された。ローカルでは WARP を Zero Trust 組織に接続し、セッションが切れていれば warp-cli debug access-reauth で認証し直す。CI では CMS_ACCESS_CLIENT_ID / CMS_ACCESS_CLIENT_SECRET を設定する'
          : '';
      throw new Error(`CMS Content API の取得に失敗した: GET ${url} は ${response.status} を返した。${hint}`);
    }
    const parsed = schema.safeParse(await response.json().catch(reportTimeout));
    if (!parsed.success) {
      throw new Error(`CMS Content API の応答の形が想定と違う: GET ${url}\n${parsed.error.message}`);
    }
    return parsed.data;
  }

  return {
    fetchPosts: async (): Promise<CmsPost[]> => (await get('/content/posts', PostsResponse)).posts,
    fetchProperties: (): Promise<CmsProperties> => get('/content/properties', PropertiesResponse),
  };
}

export type CmsClient = ReturnType<typeof createCmsClient>;

let defaultClient: CmsClient | undefined;

/** 環境変数から認証を組む共有のクライアント。最初の呼び出しで作り、以後の環境変数の変更は反映しない */
export function getCmsClient(): CmsClient {
  return (defaultClient ??= createCmsClient());
}
