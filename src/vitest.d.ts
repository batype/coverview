import type { UserConfig } from 'vitest/config';
export interface CoverViewVitestOptions { include?: string[]; reportsDirectory?: string }
export declare function withCoverView<T extends UserConfig>(config?: T, options?: CoverViewVitestOptions): T & UserConfig;
