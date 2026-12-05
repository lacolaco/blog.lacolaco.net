import type { Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import type { Plugin } from 'unified';
import { SKIP, visit } from 'unist-util-visit';

// 記事本文が使う生 HTML の `<img src="https://media.lacolaco.net/...">` (`<figure><img></figure>` などの
// figure キャプション用) は mdast→hast 変換の allowDangerousHtml 仕様により hast の raw ノードとして残る。
// 後段の rehype-image-cdn は element しか visit しないため、寸法と srcset が付かない。
// rehype-raw を使うと markdown 内の全 raw HTML が element 化されて意図しない副作用 (属性正規化など)
// が広範に出るため、対象タグを含む raw ノードのみを最小スコープで element に展開する。
//
// 誤検知回避: 単純な `<img` 部分一致だと説明テキスト (`<p>The <img> tag</p>`) や HTML コメント
// (`<!-- <img> sample -->`) も誤検知し、fromHtml が周囲の <p> を取り込んでレンダリングが壊れる。
// タグ直後に空白 + src 属性 + 記事の画像の origin を要求して、記事の画像の生 HTML だけにマッチさせる。
// `i` フラグで <IMG>/<Img> も拾う
const IMG_TAG_PATTERN = /<img\s[^>]*\bsrc=["']https:\/\/media\.lacolaco\.net\//i;

const rehypeExtractMediaHtml: Plugin<[], Root> = () => {
  return (tree: Root) => {
    visit(tree, 'raw', (node, index, parent) => {
      if (typeof node.value !== 'string') return;
      // HTML コメントブロックは展開対象外。fromHtml に通すと raw → comment ノードに
      // 変換されるため、`raw のまま保持する` 意図とずれる。文字列出力では同じ
      // ため挙動上の差は出ないが、後段プラグインの ノード type 依存処理を壊さないよう
      // 早期 return する
      if (node.value.trimStart().startsWith('<!--')) return;
      if (!IMG_TAG_PATTERN.test(node.value)) return;
      if (!parent || typeof index !== 'number') return;
      const fragment = fromHtml(node.value, { fragment: true });
      const children = fragment.children;
      parent.children.splice(index, 1, ...children);
      return [SKIP, index + children.length];
    });
  };
};

export default rehypeExtractMediaHtml;
