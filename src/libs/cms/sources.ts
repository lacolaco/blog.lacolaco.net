import type { CmsPost } from './client';

export interface PostSource {
  locale: 'ja' | 'en';
  frontmatter: Record<string, unknown>;
  markdown: string;
}

/**
 * 1 件の記事からサイトに載せる原稿を返す。ビルド (loader) と検索の品質テスト (corpus) が同じ規則で使う。
 * - 原稿は frontmatter の locale のまま返す。
 * - 翻訳は、frontmatter の auto_translate が true の ja の記事に付いたものだけを en の原稿として返す。
 *   フラグの無い記事と en の原稿に付いた翻訳は使わない (英語版はフラグを付けた記事だけに作る)。
 * - 翻訳の canonical_url は ja の原稿 (Zenn など外部のホストを指しうる) から複製された値なので落とす。
 */
export function postSources(post: CmsPost): PostSource[] {
  const sources: PostSource[] = [
    { locale: post.frontmatter.locale, frontmatter: post.frontmatter, markdown: post.markdown },
  ];
  if (post.frontmatter.locale === 'ja' && post.frontmatter.auto_translate === true && post.translation) {
    const frontmatter = { ...post.translation.frontmatter };
    delete frontmatter.canonical_url;
    sources.push({ locale: 'en', frontmatter, markdown: post.translation.markdown });
  }
  return sources;
}
