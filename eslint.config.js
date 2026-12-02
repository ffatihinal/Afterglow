// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/.next/**',
      '**/next-env.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['eslint.config.js', '*.config.ts'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // Leading underscore = intentionally unused (e.g. stripping fields with ...rest,
      // or matching a callback signature). Anything else unused is still an error.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
      ],
      eqeqeq: ['error', 'always'],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['scripts/**', '**/test/record-fixtures.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    // In tests a failed `!` assertion just fails the test, which is exactly what we want;
    // production code must handle null explicitly instead.
    files: ['**/test/**'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    files: ['eslint.config.js'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    // Small Node scripts (.mjs) outside any TS project: core rules + Node globals.
    files: ['**/scripts/**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      ...tseslint.configs.disableTypeChecked.languageOptions,
      globals: { process: 'readonly', console: 'readonly', URL: 'readonly' },
    },
    // Same trap as languageOptions: spread, or the typed rules stay switched on.
    rules: { ...tseslint.configs.disableTypeChecked.rules, 'no-console': 'off' },
  },
  {
    // The service worker is plain browser JavaScript served as-is (not part of a TS project):
    // lint it with the core rules and the service-worker globals it actually uses.
    files: ['**/public/**/*.js'],
    ...tseslint.configs.disableTypeChecked,
    // Spread disableTypeChecked's own languageOptions (which turn the TS project off);
    // a plain `languageOptions: {…}` would replace them, not merge.
    languageOptions: {
      ...tseslint.configs.disableTypeChecked.languageOptions,
      sourceType: 'script',
      globals: { self: 'readonly', URL: 'readonly' },
    },
  },
);
