import type { AstroLoggerDestination, AstroLoggerLevel } from 'astro';
import nodeLoggerDestination from 'astro/logger/node';

const SEVERITY: Record<AstroLoggerLevel, string> = {
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARNING',
  error: 'ERROR',
  silent: 'DEFAULT',
};

/**
 * Astro のログの出力先。Cloud Run では 1 件を 1 行の JSON にし、Cloud Logging に重大度と、
 * 改行を含むスタックトレースを 1 エントリとして読ませる。
 * それ以外 (astro dev / build) では Astro の標準の形式で出す。
 */
export default function cloudLoggingDestination(): AstroLoggerDestination {
  // K_SERVICE は Cloud Run が設定する環境変数
  if (!process.env.K_SERVICE) {
    return nodeLoggerDestination();
  }
  return {
    write({ level, label, message }) {
      process.stdout.write(JSON.stringify({ severity: SEVERITY[level], message, label: label ?? undefined }) + '\n');
    },
  };
}
