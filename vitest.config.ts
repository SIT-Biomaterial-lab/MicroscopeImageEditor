import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  test: {
    globals: true,
    // Use jsdom for React component tests
    environment: 'jsdom',
    setupFiles: ['./src/setupTests.ts'],
    // e2e/ は Playwright のテストなので対象外
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8', // use V8 coverage provider
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.{ts,tsx}'],
      // カバレッジがこの値を下回ると CI が失敗する
      thresholds: {
        statements: 95,
        branches: 85,
        functions: 95,
        lines: 95,
      },
      exclude: [
        'src/**/*.d.ts',
        'src/**/__tests__/**',
        'src/test/**',
        'src/setupTests.ts',
        // エントリーポイントと、shadcn/ui が生成した部品は対象外
        'src/main.tsx',
        'src/components/ui/**',
      ],
    },
  },
});
