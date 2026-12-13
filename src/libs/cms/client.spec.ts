import { describe, expect, it, vi } from 'vitest';
import { CMS_BASE_URL, createCmsClient } from './client';

const post = {
  article_id: 'a1',
  revision: 3,
  frontmatter: { slug: 'hello', locale: 'ja' },
  markdown: '本文',
  media: [
    {
      block_id: 'b1',
      bytes: 10,
      content_type: 'image/png',
      key: 'abc.png',
      kind: 'image',
      url: 'https://media.lacolaco.net/abc.png',
    },
  ],
  english: null,
  translation: null,
};

function jsonResponse(body: unknown, init?: ResponseInit): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' }, ...init });
}

describe('createCmsClient', () => {
  it('Content API の posts を読み、認証ヘッダーなしで redirect を手動にする (ローカル開発)', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ posts: [post] }));
    const client = createCmsClient({ fetch: fetchMock, env: {} });

    const posts = await client.fetchPosts();

    expect(posts).toHaveLength(1);
    expect(posts[0].article_id).toBe('a1');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${CMS_BASE_URL}/content/posts`);
    expect(init.redirect).toBe('manual');
    expect(new Headers(init.headers).has('CF-Access-Client-Id')).toBe(false);
    expect(new Headers(init.headers).has('CF-Access-Client-Secret')).toBe(false);
  });

  it('CI では service token のヘッダーを付ける', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ posts: [] }));
    const client = createCmsClient({
      fetch: fetchMock,
      env: { CMS_ACCESS_CLIENT_ID: 'id-1', CMS_ACCESS_CLIENT_SECRET: 'secret-1' },
    });

    await client.fetchPosts();

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = new Headers(init.headers);
    expect(headers.get('CF-Access-Client-Id')).toBe('id-1');
    expect(headers.get('CF-Access-Client-Secret')).toBe('secret-1');
  });

  it('service token の片方だけが設定されているときは失敗する', async () => {
    const client = createCmsClient({ fetch: vi.fn(), env: { CMS_ACCESS_CLIENT_ID: 'id-1' } });

    await expect(client.fetchPosts()).rejects.toThrow(/CMS_ACCESS_CLIENT_SECRET/);
  });

  it('Access のログインへの 302 は、空のサイトを作らずに明確なメッセージで失敗する', async () => {
    const fetchMock = vi.fn(
      async () => new Response(null, { status: 302, headers: { location: 'https://x.cloudflareaccess.com/login' } }),
    );
    const client = createCmsClient({ fetch: fetchMock, env: {} });

    await expect(client.fetchPosts()).rejects.toThrow(/302.*Access.*WARP.*access-reauth.*CMS_ACCESS_CLIENT_ID/s);
  });

  it('応答が無いときは上限の時間で、タイムアウトと分かるメッセージで失敗する', async () => {
    const client = createCmsClient({
      fetch: (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason as Error));
        }),
      env: {},
      timeoutMs: 10,
    });

    await expect(client.fetchPosts()).rejects.toThrow(/秒以内に終わらなかった/);
  });

  it('本文の読み込み中に上限の時間を過ぎても、タイムアウトと分かるメッセージで失敗する', async () => {
    const client = createCmsClient({
      fetch: async (_url, init) =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('{"posts":['));
              init?.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
            },
          }),
          { status: 200 },
        ),
      env: {},
      timeoutMs: 10,
    });

    await expect(client.fetchPosts()).rejects.toThrow(/秒以内に終わらなかった/);
  });

  it('200 以外は失敗する', async () => {
    const client = createCmsClient({ fetch: async () => new Response('boom', { status: 500 }), env: {} });

    await expect(client.fetchPosts()).rejects.toThrow(/500/);
  });

  it('API の形が違うときは失敗する', async () => {
    const client = createCmsClient({ fetch: async () => jsonResponse({ posts: [{ article_id: 'a1' }] }), env: {} });

    await expect(client.fetchPosts()).rejects.toThrow(/posts/);
  });

  it('frontmatter.locale が ja でも en でもない記事は失敗する', async () => {
    const bad = { ...post, frontmatter: { slug: 'x', locale: 'fr' } };
    const client = createCmsClient({ fetch: async () => jsonResponse({ posts: [bad] }), env: {} });

    await expect(client.fetchPosts()).rejects.toThrow(/locale/);
  });

  it('width と height は、あるときだけ読める', async () => {
    const withDims = { ...post, media: [{ ...post.media[0], width: 640, height: 480 }] };
    const client = createCmsClient({ fetch: async () => jsonResponse({ posts: [post, withDims] }), env: {} });

    const [without, withSize] = await client.fetchPosts();

    expect(without.media[0].width).toBeUndefined();
    expect(withSize.media[0]).toMatchObject({ width: 640, height: 480 });
  });

  it('properties は tags と channels の定義を順序のまま返す', async () => {
    const defs = {
      tags: [{ id: 't1', name: 'Angular', color: 'red', description: null }],
      channels: [
        { id: 'c1', name: 'Code', color: 'blue', description: null },
        { id: 'c2', name: 'Life', color: 'purple', description: 'x' },
      ],
    };
    const fetchMock = vi.fn(async () => jsonResponse(defs));
    const client = createCmsClient({ fetch: fetchMock, env: {} });

    const properties = await client.fetchProperties();

    expect(properties).toEqual(defs);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(`${CMS_BASE_URL}/content/properties`);
  });
});
