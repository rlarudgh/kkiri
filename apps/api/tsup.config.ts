import { defineConfig } from 'tsup';

// Bundles the API, worker and admin:grant entry points with workspace packages inlined.
// tsup switches to SWC automatically because emitDecoratorMetadata is enabled (needed by Nest DI).
export default defineConfig({
  entry: { main: 'src/main.ts', worker: 'src/worker.ts', 'grant-admin': 'src/grant-admin.ts' },
  format: ['cjs'],
  target: 'node22',
  platform: 'node',
  sourcemap: true,
  clean: true,
  noExternal: [/^@kkiri\//],
});
