type RuntimeGlobalScope = typeof globalThis & {
  URL?: typeof URL;
  URLSearchParams?: typeof URLSearchParams;
};

export const ensureFigmaMainRuntimeGlobals = (): void => {
  const scope = globalThis as RuntimeGlobalScope;

  if (typeof scope.URLSearchParams !== "function") {
    scope.URLSearchParams = FigmaURLSearchParams as unknown as typeof URLSearchParams;
  }

  if (typeof scope.URL !== "function") {
    scope.URL = FigmaURL as unknown as typeof URL;
  }
};

class FigmaURL {
  readonly hash: string;
  readonly host: string;
  readonly hostname: string;
  readonly href: string;
  readonly origin: string;
  readonly pathname: string;
  readonly protocol: string;
  readonly search: string;
  readonly searchParams: URLSearchParams;

  constructor(input: string | URL, base?: string | URL) {
    const parsed = parseAbsoluteUrl(resolveUrl(String(input), base === undefined ? undefined : String(base)));
    this.protocol = parsed.protocol;
    this.host = parsed.host;
    this.hostname = parsed.hostname;
    this.origin = parsed.origin;
    this.pathname = parsed.pathname;
    this.search = parsed.search;
    this.hash = parsed.hash;
    this.href = `${this.origin}${this.pathname}${this.search}${this.hash}`;
    this.searchParams = new FigmaURLSearchParams(this.search) as unknown as URLSearchParams;
  }

  toJSON(): string {
    return this.href;
  }

  toString(): string {
    return this.href;
  }
}

class FigmaURLSearchParams {
  private readonly entries: Array<[string, string]> = [];

  constructor(init?: string | Record<string, string | number | boolean> | Array<[string, string]>) {
    if (init === undefined) return;

    if (typeof init === "string") {
      const query = init.startsWith("?") ? init.slice(1) : init;
      if (!query) return;
      query.split("&").forEach((part) => {
        const [rawKey, rawValue = ""] = part.split("=");
        this.append(decodeQueryPart(rawKey), decodeQueryPart(rawValue));
      });
      return;
    }

    if (Array.isArray(init)) {
      init.forEach(([key, value]) => this.append(key, value));
      return;
    }

    Object.entries(init).forEach(([key, value]) => this.append(key, String(value)));
  }

  append(key: string, value: string): void {
    this.entries.push([key, value]);
  }

  get(key: string): string | null {
    return this.entries.find(([entryKey]) => entryKey === key)?.[1] ?? null;
  }

  set(key: string, value: string): void {
    const existingIndex = this.entries.findIndex(([entryKey]) => entryKey === key);
    if (existingIndex === -1) {
      this.append(key, value);
      return;
    }

    this.entries.splice(existingIndex, 1, [key, value]);
    for (let index = this.entries.length - 1; index > existingIndex; index -= 1) {
      if (this.entries[index][0] === key) this.entries.splice(index, 1);
    }
  }

  toString(): string {
    return this.entries.map(([key, value]) => `${encodeQueryPart(key)}=${encodeQueryPart(value)}`).join("&");
  }
}

const parseAbsoluteUrl = (value: string) => {
  const match = value.match(/^([a-z][a-z0-9+.-]*:)?\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/i);
  if (!match?.[1]) {
    throw new TypeError("Invalid URL");
  }

  const protocol = match[1];
  const host = match[2];
  const pathname = match[3] || "/";
  const search = match[4] ?? "";
  const hash = match[5] ?? "";
  const hostname = parseHostname(host);
  const origin = `${protocol}//${host}`;

  return { hash, host, hostname, origin, pathname, protocol, search };
};

const resolveUrl = (input: string, base?: string): string => {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) return input;
  if (base === undefined) throw new TypeError("Invalid URL");

  const parsedBase = parseAbsoluteUrl(base);
  if (input.startsWith("//")) return `${parsedBase.protocol}${input}`;
  if (input.startsWith("/")) return `${parsedBase.origin}${input}`;

  const baseDirectory = parsedBase.pathname.endsWith("/")
    ? parsedBase.pathname
    : parsedBase.pathname.slice(0, parsedBase.pathname.lastIndexOf("/") + 1);
  return `${parsedBase.origin}${baseDirectory}${input}`;
};

const parseHostname = (host: string): string => {
  const withoutCredentials = host.replace(/^.*@/, "");
  if (withoutCredentials.startsWith("[")) {
    return withoutCredentials.slice(1, withoutCredentials.indexOf("]"));
  }

  return withoutCredentials.split(":")[0];
};

const encodeQueryPart = (value: string): string => encodeURIComponent(value).replace(/%20/g, "+");

const decodeQueryPart = (value: string): string => decodeURIComponent(value.replace(/\+/g, " "));
