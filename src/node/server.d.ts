export interface CoverViewServerOptions { root?: string; report?: string; port?: number; include?: string[] }
export declare function startCoverView(options?: CoverViewServerOptions): Promise<{ url: string; close(): Promise<void> }>;
