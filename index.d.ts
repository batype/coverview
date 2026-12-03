export interface CoverageMetric { total: number; covered: number; pct: number | null }
export type CoverageKind = 'lines' | 'functions' | 'branches' | 'statements';
export interface CoverageIssue { kind: 'line' | 'function' | 'branch'; line: number; title: string; detail: string }
export interface CoverageFile { id: string; path: string; metrics: Record<CoverageKind, CoverageMetric>; lines: Array<{ line: number; hits: number; state: 'hit' | 'miss' | 'partial' }>; issues: CoverageIssue[]; statementRanges?: Array<{ start: number; end: number; hits: number }> }
export interface CoverageReport { files: CoverageFile[]; summary: Record<CoverageKind, CoverageMetric>; fileCount: number; uncoveredFiles: number; issueCount: number }
export declare function normalizeReport(raw: unknown, options?: { root?: string }): CoverageReport;
export declare function inferRoot(raw: Record<string, unknown>): string;
