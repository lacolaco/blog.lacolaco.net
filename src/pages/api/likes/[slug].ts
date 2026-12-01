import { inspect } from 'node:util';
import { isIP } from 'node:net';
import type { APIContext } from 'astro';
import { FirestoreClient, MetadataService } from '../../../libs/firestore';
import { ClientId, LikesRepository, Slug } from '../../../libs/likes';

export const prerender = false;

// レート制限: IP+slug単位、1秒1回、LRU Map上限1000
// プロセスメモリ上の状態のため、Cloud Runスケールアウト時はインスタンス間で共有されない。
// 個人ブログの同時アクセス頻度では実質的に問題にならない。
const RATE_LIMIT_WINDOW_MS = 1000;
const RATE_LIMIT_MAX_ENTRIES = 1000;
const rateLimitMap = new Map<string, number>();

let repository: LikesRepository | null = null;

function getRepository(): LikesRepository {
  if (!repository) {
    // import.meta.envはViteがビルド時に静的置換するため、Cloud Runの実行時環境変数を読めない
    const database = process.env.FIRESTORE_DATABASE;
    if (!database) {
      throw new Error('FIRESTORE_DATABASE is not set');
    }
    repository = new LikesRepository(new FirestoreClient(database, new MetadataService()));
  }
  return repository;
}

/** レート制限チェック。制限中ならtrueを返す */
function isRateLimited(key: string, now: number): boolean {
  const lastTime = rateLimitMap.get(key);
  if (lastTime !== undefined && now - lastTime < RATE_LIMIT_WINDOW_MS) {
    // エントリ位置を変更しない: 攻撃者のエントリをLRU保護すると
    // 正規ユーザーが先にエビクションされるため
    return true;
  }
  // LRU: 既存キーを末尾に移動するため削除→再挿入
  rateLimitMap.delete(key);
  if (rateLimitMap.size >= RATE_LIMIT_MAX_ENTRIES) {
    for (const firstKey of rateLimitMap.keys()) {
      rateLimitMap.delete(firstKey);
      break;
    }
  }
  rateLimitMap.set(key, now);
  return false;
}

/**
 * レート制限の単位にする読者のアドレス。
 * Cloudflare 経由ではソケットの相手が前段になるため、Cloudflare が上書きする CF-Connecting-IP を使う。
 * run.app への直接アクセスではこのヘッダーを偽装でき制限を避けられるが、重複いいねは ClientId で防いでいるため受け入れる。
 * X-Forwarded-For は先頭を読者が偽装できるため使わない。
 */
function rateLimitClient(context: APIContext): { address: string; source: 'cf-connecting-ip' | 'socket' } {
  const cfConnectingIp = context.request.headers.get('cf-connecting-ip');
  if (cfConnectingIp && isIP(cfConnectingIp)) {
    return { address: cfConnectingIp, source: 'cf-connecting-ip' };
  }
  return { address: context.clientAddress, source: 'socket' };
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extraHeaders },
  });
}

export async function GET(context: APIContext): Promise<Response> {
  const slugResult = Slug.safeParse(context.params.slug);
  if (!slugResult.success) {
    return jsonResponse({ error: 'Invalid slug' }, 400);
  }
  const slug = slugResult.data;

  const rawClientId = context.request.headers.get('x-client-id') ?? '';
  const clientIdResult = rawClientId ? ClientId.safeParse(rawClientId.toLowerCase()) : null;
  if (clientIdResult && !clientIdResult.success) {
    return jsonResponse({ error: 'Invalid client ID' }, 400);
  }
  const clientId = clientIdResult?.data ?? null;

  try {
    const repo = getRepository();
    const status = await repo.getLikeStatus(slug, clientId);
    return jsonResponse(status);
  } catch (error) {
    context.logger.error(`[likes API] unexpected error: ${inspect(error)}`);
    return jsonResponse({ error: 'Internal server error' }, 500);
  }
}

export async function POST(context: APIContext): Promise<Response> {
  const slugResult = Slug.safeParse(context.params.slug);
  if (!slugResult.success) {
    return jsonResponse({ error: 'Invalid slug' }, 400);
  }
  const slug = slugResult.data;

  const rawClientId = context.request.headers.get('x-client-id') ?? '';
  if (!rawClientId) {
    return jsonResponse({ error: 'x-client-id header is required' }, 400);
  }
  const clientIdResult = ClientId.safeParse(rawClientId.toLowerCase());
  if (!clientIdResult.success) {
    return jsonResponse({ error: 'Invalid client ID' }, 400);
  }
  const clientId = clientIdResult.data;

  const client = rateLimitClient(context);
  context.logger.info(`[likes API] rate limit key source: ${client.source}`);
  const rateLimitKey = `${client.address}:${slug}`;
  if (isRateLimited(rateLimitKey, Date.now())) {
    return jsonResponse({ error: 'Too many requests' }, 429, {
      'Retry-After': String(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)),
    });
  }

  try {
    const repo = getRepository();
    const status = await repo.toggleLike(slug, clientId);
    return jsonResponse(status);
  } catch (error) {
    context.logger.error(`[likes API] unexpected error: ${inspect(error)}`);
    return jsonResponse({ error: 'Internal server error' }, 500);
  }
}
