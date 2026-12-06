import { PRODUCTION_HOSTNAME } from '../../site-constants.ts';

/**
 * OG画像に描画するサイトのドメイン名。
 * SSRルート (generate.ts) が使う。
 */
export const SITE_DOMAIN_NAME = PRODUCTION_HOSTNAME;

/**
 * OG画像の描画に使うフォント。
 * image.tsx (描画) とフォント取得処理が同じ名前を指す必要がある。
 * 片方だけ変えると、フォントが見つからず生成時に失敗する。
 */
export const FONT_FAMILY_SANS = 'Zen Kaku Gothic New';
export const FONT_FAMILY_MONO = 'Source Code Pro';
