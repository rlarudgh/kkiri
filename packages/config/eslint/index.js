// Shared ESLint flat-config presets for kkiri.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';

/** Base rules for every TypeScript package. */
export const base = tseslint.config(
  { ignores: ['dist/**', '.next/**', 'coverage/**', '**/generated/**', 'next-env.d.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      'no-console': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      'no-warning-comments': ['error', { terms: ['todo'], location: 'start' }],
    },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
  },
);

const LAYERS = ['app', 'views', 'widgets', 'features', 'entities', 'shared'];

/** Feature-Sliced Design import rules for apps/web and apps/mobile `src/`. */
export const fsd = [
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { boundaries },
    settings: {
      'boundaries/include': ['src/**/*'],
      // Resolves the `@/*` path alias from each app's tsconfig so alias imports are checked too.
      'import/resolver': { typescript: { alwaysTryTypes: true } },
      'boundaries/elements': [
        { type: 'app', pattern: 'src/app', mode: 'folder' },
        { type: 'views', pattern: 'src/views/*', mode: 'folder', capture: ['slice'] },
        { type: 'widgets', pattern: 'src/widgets/*', mode: 'folder', capture: ['slice'] },
        { type: 'features', pattern: 'src/features/*', mode: 'folder', capture: ['slice'] },
        { type: 'entities', pattern: 'src/entities/*', mode: 'folder', capture: ['slice'] },
        { type: 'shared', pattern: 'src/shared', mode: 'folder' },
      ],
    },
    rules: {
      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          rules: LAYERS.map((layer, i) => ({
            from: layer,
            // Imports inside one slice are not checked; other slices of the same layer are denied.
            allow: LAYERS.slice(i + 1),
          })),
        },
      ],
    },
  },
];
