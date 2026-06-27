export interface FetchResponseLike {
  readonly headers?: {
    get(name: string): string | null;
  };
  readonly ok: boolean;
  readonly status: number;
  readonly statusText: string;
  json(): Promise<unknown>;
  text?(): Promise<string>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<FetchResponseLike>;

export const defaultFetch: FetchLike = (input, init) => fetch(input, init);
