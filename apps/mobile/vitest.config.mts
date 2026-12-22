import { defineConfig } from 'vitest/config';

// Only pure modules are unit-tested; native modules (expo-*) are exercised on a simulator.
export default defineConfig({ test: { include: ['test/**/*.test.ts'] } });
