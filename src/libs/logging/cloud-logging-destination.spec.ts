import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AstroLoggerMessage } from 'astro';
import cloudLoggingDestination from './cloud-logging-destination';

function captureStdout(): string[] {
  const written: string[] = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk) => {
    written.push(String(chunk));
    return true;
  });
  return written;
}

function event(level: AstroLoggerMessage['level'], message: string): AstroLoggerMessage {
  return { level, label: 'router', message, newLine: true };
}

describe('cloudLoggingDestination', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe('Cloud Run で動くとき', () => {
    it('複数行のエラーを、重大度 ERROR の 1 行の JSON として、メッセージを失わずに出す', () => {
      vi.stubEnv('K_SERVICE', 'blog');
      const written = captureStdout();
      const message =
        'Failed to fetch https://example.invalid:\nError: boom\n    at a (file.js:1:1)\n    at b (file.js:2:2)';

      cloudLoggingDestination().write(event('error', message));

      expect(written.join('').split('\n').filter(Boolean)).toHaveLength(1);
      expect(JSON.parse(written[0])).toEqual({ severity: 'ERROR', message, label: 'router' });
    });

    it.each([
      ['warn', 'WARNING'],
      ['info', 'INFO'],
      ['debug', 'DEBUG'],
    ] as const)('%s を重大度 %s として出す', (level, severity) => {
      vi.stubEnv('K_SERVICE', 'blog');
      const written = captureStdout();

      cloudLoggingDestination().write(event(level, 'msg'));

      expect(JSON.parse(written[0])).toMatchObject({ severity, message: 'msg' });
    });
  });

  it('Cloud Run の外では JSON にせず、Astro の標準の形式で出す', () => {
    vi.stubEnv('K_SERVICE', '');
    const written = captureStdout();

    cloudLoggingDestination().write(event('info', 'Server listening'));

    expect(written.join('')).toContain('Server listening');
    expect((): unknown => JSON.parse(written.join(''))).toThrow();
  });
});
