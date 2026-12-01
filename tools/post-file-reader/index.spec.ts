import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { test, type TestContext } from 'node:test';
import { listPostFiles, NotAPostError, PostValidationError, readPostFile, readPostFileLenient } from './index.ts';

const markdown = [
  '---',
  'slug: 日本語',
  'title: テスト記事',
  'locale: en',
  'created_time: 2024-01-02T03:04:05.000Z',
  'last_edited_time: 2024-02-03T04:05:06.000Z',
  'published: true',
  'channels: [Angular]',
  'features: {mermaid: true}',
  '---',
  '',
  '本文',
  '---',
  '続き',
  '',
].join('\n');

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'post-file-reader-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return {
    root,
    write: (name: string, content = markdown) => {
      const file = join(root, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content, 'utf8');
      return file;
    },
  };
}

for (const [name, eol] of [
  ['LF', '\n'],
  ['CRLF', '\r\n'],
] as const) {
  test(`${name} の frontmatter と本文を読み、slug は frontmatter、locale はファイル名から得る`, (t) => {
    const { write } = fixture(t);
    const raw = markdown.replace(/\n/g, eol);
    const file = write('other-name.md', raw);
    const lenient = readPostFileLenient(file);
    assert.deepEqual(lenient, {
      frontmatter: {
        slug: '日本語',
        title: 'テスト記事',
        locale: 'en',
        created_time: '2024-01-02T03:04:05.000Z',
        last_edited_time: '2024-02-03T04:05:06.000Z',
        published: true,
        channels: ['Angular'],
        features: { mermaid: true },
      },
      body: ['本文', '---', '続き', ''].join(eol),
      markdown: raw,
    });
    const post = readPostFile(file);
    assert.equal(post.slug, '日本語');
    assert.equal(post.locale, 'ja');
    assert.equal(post.title, 'テスト記事');
    assert.equal(post.createdTime.toISOString(), '2024-01-02T03:04:05.000Z');
    assert.equal(post.lastEditedTime?.toISOString(), '2024-02-03T04:05:06.000Z');
    assert.equal(post.published, true);
    assert.deepEqual(post.channels, ['Angular']);
    assert.deepEqual(post.frontmatter.features, { mermaid: true });
    assert.equal(post.body, ['本文', '---', '続き', ''].join(eol));
    assert.equal(readPostFile(write('other-name.en.md', markdown.replace('locale: en', 'locale: ja'))).locale, 'en');
  });
}

for (const line of ['published: false', 'published: "true"', '']) {
  test(`公開フラグは YAML の true だけを公開とする (${line || '指定なし'})`, (t) => {
    const file = fixture(t).write('draft.md', markdown.replace('published: true', line));
    assert.equal(readPostFile(file).published, false);
  });
}

for (const [name, content, ErrorType, reason] of [
  ['missing', '本文のみ', NotAPostError, /frontmatter がない/],
  ['unclosed', '---\ntitle: x\n---suffix\n', NotAPostError, /frontmatter がない/],
  ['invalid-yaml', '---\ntags: [1,\n---\n', PostValidationError, /frontmatter を読めない/],
  ['empty', '---\n---', NotAPostError, /frontmatter が記事の形をしていない/],
  ['blank-line', '---\n\n---', NotAPostError, /frontmatter が記事の形をしていない/],
  ['null', '---\nnull\n---\n', NotAPostError, /frontmatter が記事の形をしていない/],
  ['set', '---\n!!set\n? a\n---\n', NotAPostError, /frontmatter が記事の形をしていない/],
  ['array', '---\n- a\n- b\n---\n', NotAPostError, /frontmatter が記事の形をしていない/],
  ['scalar', '---\n本文\n---\n', NotAPostError, /frontmatter が記事の形をしていない/],
] as const) {
  test(`不正な frontmatter (${name}) は両方の読み込みで同じエラーになる`, (t) => {
    const file = fixture(t).write(`${name}.md`, content);
    for (const read of [readPostFileLenient, readPostFile]) {
      assert.throws(
        () => read(file),
        (error: unknown) => error instanceof ErrorType && error.message.includes(file) && reason.test(error.message),
      );
    }
  });
}

for (const [name, content, reason] of [
  ['missing-slug', markdown.replace('slug: 日本語\n', ''), /slug/],
  ['empty-slug', markdown.replace('slug: 日本語', 'slug: ""'), /slug/],
  ['missing-title', markdown.replace('title: テスト記事\n', ''), /title/],
  ['invalid-date', markdown.replace('2024-01-02T03:04:05.000Z', 'x'), /created_time/],
  ['invalid-channels', markdown.replace('[Angular]', '[1]'), /channels/],
] as const) {
  test(`不正な frontmatter (${name}) はパスと理由を含むエラーになる`, (t) => {
    const file = fixture(t).write(`${name}.md`, content);
    assert.throws(
      () => readPostFile(file),
      (error: unknown) =>
        error instanceof PostValidationError && error.message.includes(file) && reason.test(error.message),
    );
  });
}

test('Notion は直下、直接執筆は再帰で両言語の Markdown だけを列挙する', (t) => {
  const { root, write } = fixture(t);
  const included = ['notion/posts/a.md', 'notion/posts/a.en.md', 'posts/b.md', 'posts/sub/c.en.md'];
  for (const name of [
    ...included,
    'notion/posts/sub/d.md',
    'notion/posts/manifest.json',
    'posts/sub/notes.txt',
    'other/e.md',
  ]) {
    write(name);
  }
  assert.deepEqual(
    listPostFiles(root)
      .map((file) => relative(root, file))
      .sort(),
    included.sort(),
  );
});

test('通常の列挙は glob と同様にリンクをたどり、循環と隠しファイルを除く', (t) => {
  const { root, write } = fixture(t);
  const source = write('source/a.md');
  write('source/.hidden.md');
  write('posts/.hidden/b.md');
  mkdirSync(join(root, 'notion/posts'), { recursive: true });
  symlinkSync(source, join(root, 'notion/posts/link.md'));
  symlinkSync(join(root, 'source'), join(root, 'notion/posts/sub'));
  symlinkSync(join(root, 'source'), join(root, 'posts/sub'));
  symlinkSync(join(root, 'source'), join(root, 'source/loop'));
  assert.deepEqual(
    listPostFiles(root)
      .map((file) => relative(root, file))
      .sort(),
    ['notion/posts/link.md', 'posts/sub/a.md'],
  );
  assert.deepEqual(listPostFiles(root, 'notion'), []);
});

test('glob は不在の記事ルートを許し、翻訳用の列挙は Notion ルートを必須とする', (t) => {
  const { root, write } = fixture(t);
  assert.deepEqual(listPostFiles(root), []);
  const authored = write('posts/draft.md');
  assert.deepEqual(listPostFiles(root), [authored]);
  assert.throws(() => listPostFiles(root, 'notion'), { code: 'ENOENT' });
});

test('閉じの区切りの後ろの空白は frontmatter の終端として扱う', (t) => {
  const file = fixture(t).write('trailing.md', markdown.replace('---\n\n本文', '--- \t\n\n本文'));
  assert.equal(readPostFile(file).body, ['本文', '---', '続き', ''].join('\n'));
});
