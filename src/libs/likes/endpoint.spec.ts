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
    logger.info.mockClear();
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

    describe('レート制限の単位', () => {
      const clientId = { 'x-client-id': 'aaaaaaaa-bbbb-4ccc-9ddd-eeeeeeeeeeee' };
      // Cloudflare 経由では、ソケットの相手は読者ではなく前段のアドレスになる
      const edgeAddress = '10.0.0.1';

      beforeEach(() => {
        mockToggleLike.mockResolvedValue({ count: 1, liked: true });
      });

      it.each([
        ['IPv4', '203.0.113.1', '203.0.113.2'],
        ['IPv6', '2001:db8::1', '2001:db8::2'],
      ])('CF-Connecting-IP (%s) が異なる読者は、同じ前段を通っても互いに 429 にならない', async (_, ipA, ipB) => {
        const slug = `unit-cf-distinct-${ipA}`.replace(/[^a-z0-9-]/g, '-');

        const resA = await POST(createContext('POST', slug, { ...clientId, 'cf-connecting-ip': ipA }, edgeAddress));
        const resB = await POST(createContext('POST', slug, { ...clientId, 'cf-connecting-ip': ipB }, edgeAddress));

        expect(resA.status).toBe(200);
        expect(resB.status).toBe(200);
      });

      it.each([
        ['IPv4', '203.0.113.1'],
        ['IPv6', '2001:db8::1'],
      ])('CF-Connecting-IP (%s) が同じ読者の 1 秒以内の 2 回目は、前段が異なっても 429 になる', async (_, ip) => {
        const slug = `unit-cf-same-${ip}`.replace(/[^a-z0-9-]/g, '-');

        const res1 = await POST(createContext('POST', slug, { ...clientId, 'cf-connecting-ip': ip }, '10.0.0.1'));
        const res2 = await POST(createContext('POST', slug, { ...clientId, 'cf-connecting-ip': ip }, '10.0.0.2'));

        expect(res1.status).toBe(200);
        expect(res2.status).toBe(429);
      });

      it.each([
        ['無い', 'absent', undefined],
        ['空文字の', 'empty', ''],
        ['IP でない', 'invalid', 'not-an-ip'],
      ])('CF-Connecting-IP が%sときは、ソケットの相手を単位にする', async (_, key, cfIp) => {
        const slug = `unit-socket-${key}`;
        const headers = cfIp === undefined ? clientId : { ...clientId, 'cf-connecting-ip': cfIp };

        const resA = await POST(createContext('POST', slug, headers, '198.51.100.1'));
        const resB = await POST(createContext('POST', slug, headers, '198.51.100.2'));
        const resA2 = await POST(createContext('POST', slug, headers, '198.51.100.1'));

        expect(resA.status).toBe(200);
        expect(resB.status).toBe(200);
        expect(resA2.status).toBe(429);
      });

      it('X-Forwarded-For だけを変えても、制限は避けられない', async () => {
        const slug = 'unit-xff-spoof';

        const res1 = await POST(
          createContext('POST', slug, { ...clientId, 'x-forwarded-for': '192.0.2.1' }, '198.51.100.1'),
        );
        const res2 = await POST(
          createContext('POST', slug, { ...clientId, 'x-forwarded-for': '192.0.2.2' }, '198.51.100.1'),
        );

        expect(res1.status).toBe(200);
        expect(res2.status).toBe(429);
      });

      it.each([
        ['cf-connecting-ip', { 'cf-connecting-ip': '203.0.113.9' }],
        ['socket', {}],
      ])('使った単位の出どころ (%s) をログに出し、IP は出さない', async (source, extra) => {
        await POST(createContext('POST', `unit-log-${source}`, { ...clientId, ...extra }, '198.51.100.9'));

        expect(logger.info).toHaveBeenCalledTimes(1);
        const message = logger.info.mock.calls[0][0];
        expect(message).toContain(`rate limit key source: ${source}`);
        expect(message).not.toContain('203.0.113.9');
        expect(message).not.toContain('198.51.100.9');
      });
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
