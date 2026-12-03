export interface CoverViewServerOptions { root?: string; report?: string; port?: number; include?: string[]; exclude?: string[]; baseRef?: string }
export declare function startCoverView(options?: CoverViewServerOptions): Promise<{ url: string; close(): Promise<void> }>;
