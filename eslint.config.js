// @ts-check
import eslint from '@eslint/js';
import { globalIgnores } from 'eslint/config';
import { importX } from 'eslint-plugin-import-x';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  globalIgnores(['.*', '**/*.js', 'node_modules', 'coverage', 'dist', 'build', 'functions', 'public']),
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  eslint.configs.recommended,
  {
    // 宣言していない依存は shamefully-hoist で偶然解決されるだけで、パッケージマネージャの更新で壊れる。
    // 型だけの import (hast、mdast、unist など) の @types/* の宣言漏れは、このルールでは検出できない。
    // 対象外: *.js (eslint.config.js、tailwind.config.js) は globalIgnores で lint 自体の対象外、
    // *.astro は ESLint のパーサーを設定していないため対象外。
    files: ['src/**/*.{ts,tsx}', 'tools/**/*.ts', 'astro.config.ts', 'vitest.config.ts'],
    plugins: { 'import-x': importX },
    rules: {
      'import-x/no-extraneous-dependencies': [
        'error',
        {
          // 本番イメージは pnpm install --prod で devDependencies を入れない。
          // devDependencies の import を許すのは、本番に載らないファイルだけにする。
          devDependencies: ['tools/**/*.ts', 'src/**/*.{spec,test}.{ts,tsx}', 'astro.config.ts', 'vitest.config.ts'],
        },
      ],
    },
  },
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    settings: {},
    extends: [tseslint.configs.recommendedTypeChecked],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['tools/**/*.ts'],
    settings: {},
    extends: [tseslint.configs.recommendedTypeChecked],
    rules: {
      'no-shadow': 'off',
      '@typescript-eslint/no-shadow': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['tools/**/*.spec.ts', 'tools/**/*.eval.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    rules: {
      '@typescript-eslint/no-floating-promises': ['off'],
    },
  },
  {
    // テストの偽物 (fetch、ローダーの context) は Promise を返す契約だけを満たせばよく、await を要しない
    files: ['src/**/*.spec.ts'],
    rules: { '@typescript-eslint/require-await': 'off' },
  },
);
