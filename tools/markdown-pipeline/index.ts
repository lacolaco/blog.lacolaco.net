import { unified, type MarkdownProcessor, type UnifiedResolvedOptions } from '@astrojs/markdown-remark';
import type { SyntaxHighlightConfig, ShikiConfig } from '@astrojs/markdown-remark';
import rehypeGithubAlert from 'rehype-github-alert';
import rehypeGithubEmoji from 'rehype-github-emoji';
import rehypeKatex from 'rehype-katex';
import rehypeMermaid from 'rehype-mermaid';
import remarkBreaks from 'remark-breaks';
import remarkMath from 'remark-math';
import rehypeExtractMediaHtml from '../rehype-extract-media-html/index.ts';
import rehypeImageCdn from '../rehype-image-cdn/index.ts';
import remarkEmbed from '../remark-embed/index.ts';

interface MarkdownConfig {
  processor: MarkdownProcessor<UnifiedResolvedOptions>;
  syntaxHighlight: SyntaxHighlightConfig;
  shikiConfig: ShikiConfig;
}

/**
 * 記事の Markdown を HTML にする設定。astro.config.ts の `markdown` と、その検査 (index.spec.ts) が共有する。
 *
 * Astro v7 の既定の処理系は Sätteri に変わった。Sätteri は remark / rehype のプラグインを実行しないため、
 * 処理系を `unified()` に戻さないと、数式 (remarkMath / rehypeKatex)、Mermaid、GitHub 形式の注記、絵文字、
 * 埋め込み、画像の寸法と srcset が、エラーなしで外れる。
 * https://docs.astro.build/en/guides/upgrade-to/v7/
 *
 */
export function createMarkdownConfig(): MarkdownConfig {
  return {
    processor: unified({
      gfm: true,
      remarkPlugins: [remarkBreaks, remarkMath, remarkEmbed],
      // rehypeExtractMediaHtml は記事本文が使う <img src="https://media.lacolaco.net/..."> を含む
      // raw ノードのみを element 化する最小スコープのプラグイン。後段の rehype-image-cdn が
      // visit できるようにするため先頭に置く。対象タグを含まない raw HTML には触れない
      rehypePlugins: [
        rehypeExtractMediaHtml,
        rehypeGithubEmoji,
        rehypeGithubAlert,
        rehypeKatex,
        [rehypeMermaid, { strategy: 'pre-mermaid' }],
        rehypeImageCdn,
      ],
    }),
    syntaxHighlight: {
      type: 'shiki',
      excludeLangs: ['mermaid', 'math'],
    },
    shikiConfig: {
      theme: 'github-light',
    },
  };
}
