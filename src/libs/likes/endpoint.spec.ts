/**
 * src/pages/api/likes/[slug].ts のテスト
 *
 * このファイルはsrc/pages/ではなくsrc/libs/likes/に配置している。
 * 理由: Astroはsrc/pages/内の全ファイルをルートとして処理するため、
 * specファイルをsrc/pages/に置くとビルドが失敗する。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { APIContext } from 'astro';

const mockGetLikeStatus = vi.fn();
const mockToggleLike = vi.fn();

vi.mock('./', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./')>();
  return {
    ...actual,
    LikesRepository: vi.fn(function () {
      return { getLikeStatus: mockGetLikeStatus, toggleLike: mockToggleLike };
    }),
  };
});

vi.mock('../firestore', () => ({
  MetadataService: vi.fn(function () {}),
  FirestoreClient: vi.fn(function () {}),
}));

import { GET, POST } from '../../pages/api/likes/[slug]';

const logger = {
  info: vi.fn<(msg: string) => void>(),
  warn: vi.fn<(msg: string) => void>(),
  error: vi.fn<(msg: string) => void>(),
};

/** テスト用のAPIContextを生成する */
function createContext(
  method: string,
  slug: string,
  headers: Record<string, string> = {},
  clientAddress = '127.0.0.1',
): APIContext {
  return {
    params: { slug },
    request: new Request(`http://localhost/api/likes/${slug}`, { method, headers }),
    clientAddress,
    logger,
  } as unknown as APIContext;
}

describe('API /api/likes/[slug]', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockGetLikeStatus.mockReset();
    mockToggleLike.mockReset();
    logger.error.mockClear();
    // レート制限ウィンドウ(1秒)を超えて時間を進め、既存エントリをexpireさせる
    vi.advanceTimersByTime(1100);
    process.env.FIRESTORE_DATABASE = 'test-db';
  });

  afterEach(() => {
    vi.useRealTimers();
    // 注意: [slug].tsのmodule-level repositoryシングルトンは初期化後リセットされない。
    // FIRESTORE_DATABASE未設定時のエラーパステストを追加する場合はvi.resetModules()が必要
    delete process.env.FIRESTORE_DATABASE;
  });

  describe('GET', () => {
    // テスト27: GET 正常系
    it('正常系: 200 + { count, liked } を返す', async () => {
      mockGetLikeStatus.mockResolvedValueOnce({ count: 3, liked: true });
      const ctx = createContext('GET', 'test-slug', {
        'x-client-id': 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee',
      });

      const response = await GET(ctx);
      const body: unknown = await response.json();

      expect(response.status).toBe(200);
      expect(body).toEqual({ count: 3, liked: true });
      expect(mockGetLikeStatus).toHaveBeenCalledWith('test-slug', 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee');
    });

    // テスト28: GET clientId無し
    it('clientId無しで 200 + { count: N, liked: false } を返す', async () => {
      mockGetLikeStatus.mockResolvedValueOnce({ count: 5, liked: false });
      const ctx = createContext('GET', 'valid-slug');

      const response = await GET(ctx);
      const body: unknown = await response.json();

      expect(response.status).toBe(200);
      expect(body).toEqual({ count: 5, liked: false });
      expect(mockGetLikeStatus).toHaveBeenCalledWith('valid-slug', null);
    });

    // テスト29: GET 不正slug
    it('不正slugで 400 を返す', async () => {
      const ctx = createContext('GET', 'INVALID SLUG!');

      const response = await GET(ctx);

      expect(response.status).toBe(400);
    });

    // テスト30: GET slug長すぎ
    it('slug長すぎで 400 を返す', async () => {
      const longSlug = 'a'.repeat(201);
      const ctx = createContext('GET', longSlug);

      const response = await GET(ctx);

      expect(response.status).toBe(400);
    });

    // テスト31: GET 不正clientId
    it('不正clientIdで 400 を返す', async () => {
      const ctx = createContext('GET', 'valid-slug-2', { 'x-client-id': 'invalid!@#$' });

      const response = await GET(ctx);

      expect(response.status).toBe(400);
    });

    // GET 内部エラー
    it('内部エラーで 500 を返す', async () => {
      mockGetLikeStatus.mockRejectedValueOnce(new Error('Firestore error'));
      const ctx = createContext('GET', 'get-error', {
        'x-client-id': 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee',
      });

      const response = await GET(ctx);

      expect(response.status).toBe(500);
      // エラーは 1 件のログとして、スタックトレースごと出す
      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(logger.error.mock.calls[0][0]).toContain('Error: Firestore error\n    at ');
    });
  });

  describe('POST', () => {
    // POST 不正slug
    it('不正slugで 400 を返す', async () => {
      const ctx = createContext('POST', 'INVALID SLUG!', {
        'x-client-id': 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee',
      });

      const response = await POST(ctx);

      expect(response.status).toBe(400);
    });

    // POST slug長すぎ
    it('slug長すぎで 400 を返す', async () => {
      const ctx = createContext('POST', 'a'.repeat(201), {
        'x-client-id': 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee',
      });

      const response = await POST(ctx);

      expect(response.status).toBe(400);
    });

    // テスト32: POST 正常系
    it('正常系: 200 + { count, liked } を返す', async () => {
      mockToggleLike.mockResolvedValueOnce({ count: 1, liked: true });
      const ctx = createContext('POST', 'post-normal', {
        'x-client-id': 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee',
      });

      const response = await POST(ctx);
      const body: unknown = await response.json();

      expect(response.status).toBe(200);
      expect(body).toEqual({ count: 1, liked: true });
      expect(mockToggleLike).toHaveBeenCalledWith('post-normal', 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee');
    });

    // テスト33: POST clientId無し
    it('clientId無しで 400 を返す', async () => {
      const ctx = createContext('POST', 'post-no-client');

      const response = await POST(ctx);

      expect(response.status).toBe(400);
    });

    // POST 不正clientId
    it('不正clientIdで 400 を返す', async () => {
      const ctx = createContext('POST', 'post-invalid-client', { 'x-client-id': 'invalid!@#$' });

      const response = await POST(ctx);

      expect(response.status).toBe(400);
    });

    // テスト34: POST レート制限超過
    it('レート制限超過で 429 を返す', async () => {
      mockToggleLike.mockResolvedValue({ count: 1, liked: true });
      const slug = 'post-rate-limit';
      const headers = { 'x-client-id': 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee' };

      // 1回目: 成功
      const response1 = await POST(createContext('POST', slug, headers));
      expect(response1.status).toBe(200);

      // 2回目: レート制限（同一IP+slug、1秒以内）
      const response2 = await POST(createContext('POST', slug, headers));
      expect(response2.status).toBe(429);
      expect(response2.headers.get('Retry-After')).toBe('1');

      // 3回目: ウィンドウ満了後は再び許可される
      vi.advanceTimersByTime(1100);
      const response3 = await POST(createContext('POST', slug, headers));
      expect(response3.status).toBe(200);
    });

    // LRU eviction: 1000エントリ到達時に最古エントリが削除される
    it('レート制限マップが上限に達しても新しいリクエストは許可される', async () => {
      mockToggleLike.mockResolvedValue({ count: 1, liked: true });
      const headers = { 'x-client-id': 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee' };

      // 1000個の異なるslugでリクエストし、マップを埋める
      for (let i = 0; i < 1000; i++) {
        vi.advanceTimersByTime(1100);
        await POST(createContext('POST', `slug-${i}`, headers));
      }

      // 1001個目: LRU evictionが発動し、新しいリクエストは許可される
      vi.advanceTimersByTime(1100);
      const response = await POST(createContext('POST', 'slug-overflow', headers));
      expect(response.status).toBe(200);
    });

    // テスト35: POST 内部エラー
    it('内部エラーで 500 を返す', async () => {
      mockToggleLike.mockRejectedValueOnce(new Error('Firestore error'));
      // 他のテストのレート制限に引っかからないよう別slugを使用
      const ctx = createContext('POST', 'post-error', {
        'x-client-id': 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee',
      });

      const response = await POST(ctx);

      expect(response.status).toBe(500);
      // エラーは 1 件のログとして、スタックトレースごと出す
      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(logger.error.mock.calls[0][0]).toContain('Error: Firestore error\n    at ');
    });
  });
});
