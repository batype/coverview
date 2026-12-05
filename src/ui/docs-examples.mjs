export const vitestConfig = `import { defineConfig } from 'vitest/config';
import { withCoverView } from '@batype/coverview/vitest';

export default defineConfig(withCoverView({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx,ts,tsx}'],
      reportsDirectory: 'coverage/vitest',
      reporter: ['text', 'lcov', 'json'],
    },
  },
}));`;

export const jestConfig = `module.exports = {
  collectCoverageFrom: ['src/**/*.{js,jsx,ts,tsx}', '!src/**/*.d.ts'],
  coverageDirectory: 'coverage/jest',
  coverageReporters: ['text', 'lcov', 'json'],
};`;

export const e2eViteConfig = `import { defineConfig } from 'vite';
import istanbul from 'vite-plugin-istanbul';

export default defineConfig(({ mode }) => {
  const collectCoverage = mode === 'coverage';
  return {
    plugins: [
      // 保留项目原有的插件。
      ...(collectCoverage ? [istanbul({
        include: ['src/**/*'],
        extension: ['.js', '.jsx', '.ts', '.tsx', '.vue', '.svelte'],
        requireEnv: false,
      })] : []),
    ],
    ...(collectCoverage && { build: { sourcemap: true } }),
  };
});`;

export const playwrightFixture = `import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

export const test = base.extend<{ collectCoverage: void }>({
  collectCoverage: [async ({ page }, use) => {
    await use();
    if (page.isClosed()) return;

    const coverage = await page.evaluate(() => {
      const browser = globalThis as typeof globalThis & { __coverage__?: unknown };
      return browser.__coverage__;
    });
    if (!coverage) return;

    const dir = '.nyc_output/playwright';
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, \`\${randomUUID()}.json\`), JSON.stringify(coverage));
  }, { auto: true }],
});`;

export const cypressConfig = `import { defineConfig } from 'cypress';
import registerCodeCoverageTasks from '@cypress/code-coverage/task';

export default defineConfig({
  e2e: {
    baseUrl: 'http://127.0.0.1:4173',
    setupNodeEvents(on, config) {
      registerCodeCoverageTasks(on, config);
      return config;
    },
  },
});`;

export const cypressNyc = `{
  "nyc": {
    "report-dir": "coverage/cypress",
    "reporter": ["text", "lcov", "json"]
  }
}`;

export const nodeConfig = `{
  "all": true,
  "include": ["src/**/*.{js,mjs,cjs}"],
  "reporter": ["text", "json"],
  "reports-dir": "coverage/node"
}`;
