import { normalizeReport, type CoverageReport } from '@batype/coverview';
import { withCoverView } from '@batype/coverview/vitest';
import { startCoverView } from '@batype/coverview/server';
import { defineConfig } from 'vitest/config';
const data: CoverageReport = normalizeReport({});
const percent: number | null = data.summary.lines.pct;
void percent;
const config = defineConfig(withCoverView({ test: { include: ['tests/**/*.test.ts'] } }));
void config;
const server = startCoverView({ root: '.', port: 0 });
void server;
// @ts-expect-error port is numeric
startCoverView({ port: '4318' });
// @ts-expect-error source include is an array
withCoverView({}, { include: 'src/**' });
