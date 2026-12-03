export function withCoverView(config = {}, options = {}) {
  const coverage = config.test?.coverage ?? {};
  const reporters = coverage.reporter === undefined ? ['text', 'html', 'clover'] : Array.isArray(coverage.reporter) ? coverage.reporter : [coverage.reporter];
  return {
    ...config,
    test: { ...config.test, coverage: {
      ...coverage,
      provider: coverage.provider ?? 'v8',
      include: coverage.include ?? options.include ?? ['src/**/*.{js,ts,jsx,tsx,vue,svelte}'],
      reportsDirectory: coverage.reportsDirectory ?? options.reportsDirectory ?? 'coverage',
      reporter: reporters.includes('json') ? reporters : [...reporters, 'json'],
    } },
  };
}
