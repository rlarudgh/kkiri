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

const SAME_CONTEXT = { context: '{{ from.context }}' };
const SHARED_KERNEL = ['shared-domain', 'shared-application', 'shared-config'];

/**
 * DDD layer rules for apps/api `src/` (bounded contexts under src/modules/<context>/).
 * domain ← application ← infrastructure / presentation; contexts talk through each other's index.ts.
 */
export const ddd = [
  {
    files: ['src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'boundaries/include': ['src/**/*'],
      'import/resolver': { typescript: { alwaysTryTypes: true } },
      'boundaries/elements': [
        { type: 'generated', pattern: 'src/generated', mode: 'folder' },
        { type: 'shared-domain', pattern: 'src/shared/domain', mode: 'folder' },
        { type: 'shared-application', pattern: 'src/shared/application', mode: 'folder' },
        { type: 'shared-config', pattern: 'src/shared/config', mode: 'folder' },
        { type: 'shared-infrastructure', pattern: 'src/shared/infrastructure', mode: 'folder' },
        { type: 'shared-presentation', pattern: 'src/shared/presentation', mode: 'folder' },
        ...['domain', 'application', 'infrastructure', 'presentation'].map((layer) => ({
          type: layer,
          pattern: `src/modules/*/${layer}`,
          mode: 'folder',
          capture: ['context'],
        })),
        // index.ts (public API) and <context>.module.ts (wiring) of a context.
        { type: 'context', pattern: 'src/modules/*/*.ts', mode: 'file', capture: ['context'] },
        { type: 'composition', pattern: 'src/*.ts', mode: 'file' },
        { type: 'composition', pattern: 'src/(worker|types)', mode: 'folder' },
      ],
    },
    rules: {
      'boundaries/element-types': [
        'error',
        {
          default: 'disallow',
          rules: [
            { from: 'shared-domain', allow: ['shared-domain'] },
            { from: 'shared-application', allow: ['shared-application', 'shared-domain'] },
            {
              from: 'shared-infrastructure',
              allow: [...SHARED_KERNEL, 'shared-infrastructure', 'generated'],
            },
            { from: 'shared-presentation', allow: [...SHARED_KERNEL, 'shared-presentation'] },
            { from: 'domain', allow: ['shared-domain', ['domain', SAME_CONTEXT]] },
            {
              from: 'application',
              allow: [
                ...SHARED_KERNEL,
                ['domain', SAME_CONTEXT],
                ['application', SAME_CONTEXT],
                'context',
              ],
            },
            {
              from: 'infrastructure',
              allow: [
                ...SHARED_KERNEL,
                'shared-infrastructure',
                'generated',
                ['domain', SAME_CONTEXT],
                ['application', SAME_CONTEXT],
                ['infrastructure', SAME_CONTEXT],
              ],
            },
            {
              from: 'presentation',
              allow: [
                ...SHARED_KERNEL,
                'shared-presentation',
                ['application', SAME_CONTEXT],
                ['presentation', SAME_CONTEXT],
                'context',
              ],
            },
            {
              from: 'context',
              allow: [
                ...SHARED_KERNEL,
                'context',
                ['domain', SAME_CONTEXT],
                ['application', SAME_CONTEXT],
                ['infrastructure', SAME_CONTEXT],
                ['presentation', SAME_CONTEXT],
              ],
            },
            {
              from: 'composition',
              allow: [
                ...SHARED_KERNEL,
                'shared-infrastructure',
                'shared-presentation',
                'context',
                'composition',
              ],
            },
          ],
        },
      ],
    },
  },
  {
    // The domain model is plain TypeScript: no framework, persistence or transport.
    files: ['src/modules/*/domain/**/*.ts', 'src/shared/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@nestjs/*',
                '@prisma/*',
                'ioredis',
                'bullmq',
                'socket.io',
                'express',
                'node:*',
              ],
              message: 'Domain code must stay framework- and infrastructure-free.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/modules/*/application/**/*.ts', 'src/shared/application/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@prisma/*', 'ioredis', 'bullmq', '@nestjs/bullmq', 'socket.io', 'express'],
              message: 'Application code reaches infrastructure only through ports.',
            },
          ],
        },
      ],
    },
  },
];
