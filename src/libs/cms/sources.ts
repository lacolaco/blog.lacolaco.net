import type { CmsMedia, CmsPost } from './client';

export interface PostSource {
  locale: 'ja' | 'en';
  frontmatter: Record<string, unknown>;
  markdown: string;
  media: readonly CmsMedia[];
}

/**
 * 1 件の記事からサイトに載せる原稿を返す。tools/cms-sync が content/cms に書くファイルはこの規則で選ぶ (contentFiles)。
 * - 原稿は frontmatter の locale のまま返す。
 * - ja の記事の英語版は、手書きの英語版 (english) があればそれを、無ければ frontmatter の auto_translate が true の
 *   記事に付いた翻訳を返す。どちらも無い記事と en の原稿に付いた翻訳からは英語版を作らない。
 * - 手書きの英語版は Notion のページのまま返す。画像もそのページのものを使う。
 * - 翻訳の canonical_url は ja の原稿 (Zenn など外部のホストを指しうる) から複製された値なので落とす。
 *   翻訳は ja の原稿と同じ画像を使う。
 */
export function postSources(post: CmsPost): PostSource[] {
  const sources: PostSource[] = [
    { locale: post.frontmatter.locale, frontmatter: post.frontmatter, markdown: post.markdown, media: post.media },
  ];
  if (post.frontmatter.locale !== 'ja') return sources;
  if (post.english) {
    sources.push({
      locale: 'en',
      frontmatter: post.english.frontmatter,
      markdown: post.english.markdown,
      media: post.english.media,
    });
  } else if (post.frontmatter.auto_translate === true && post.translation) {
    const frontmatter = { ...post.translation.frontmatter };
    delete frontmatter.canonical_url;
    sources.push({ locale: 'en', frontmatter, markdown: post.translation.markdown, media: post.media });
  }
  return sources;
}
