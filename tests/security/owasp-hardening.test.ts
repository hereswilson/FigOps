import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { redactSensitiveText } from "@core/errors/AppError";
import { EffectGraphQlClient, EffectJsonHttpClient } from "@core/http/EffectProviderHttp";
import type { FetchLike } from "@core/http/FetchLike";
import { sanitizeRichText } from "@core/security/RichTextSanitizer";
import { safeExternalHref, trustExternalUrl } from "@core/security/TrustedContent";
import { buildTaskOutboxReadModel } from "@modules/task-management/Application/OutboxHandlers";
import { createOutboxEntry, failOutboxEntry } from "@modules/task-management/Domain/OutboxEntry";

describe("OWASP hardening controls", () => {
  it("keeps Figma manifest and pnpm supply-chain policy in a hardened default state", () => {
    const manifest = JSON.parse(readFileSync("manifest.json", "utf8")) as {
      readonly networkAccess: {
        readonly allowedDomains: readonly string[];
        readonly devAllowedDomains: readonly string[];
      };
    };
    const workspacePolicy = readFileSync("pnpm-workspace.yaml", "utf8");
    const npmrc = readFileSync(".npmrc", "utf8");

    expect(manifest.networkAccess.allowedDomains).not.toContain("*");
    expect(
      manifest.networkAccess.allowedDomains.filter(
        (domain) => !domain.startsWith("https://") && !domain.startsWith("wss://")
      )
    ).toEqual([]);
    expect(
      manifest.networkAccess.allowedDomains.filter(
        (domain) => domain.startsWith("wss://") && domain.includes("*")
      )
    ).toEqual([]);
    expect(manifest.networkAccess.allowedDomains).toContain("wss://api.figops.dev");
    expect(manifest.networkAccess.devAllowedDomains).toEqual(
      expect.arrayContaining([
        "http://localhost:3000",
        "http://localhost:5000",
        "http://localhost:8787",
        "ws://localhost:8787"
      ])
    );
    expect(workspacePolicy).toContain("minimumReleaseAge: 1440");
    expect(workspacePolicy).toContain("blockExoticSubdeps: true");
    expect(workspacePolicy).toContain("trustPolicy: no-downgrade");
    expect(workspacePolicy).toContain("strictDepBuilds: true");
    expect(workspacePolicy).toContain("dangerouslyAllowAllBuilds: false");
    expect(workspacePolicy).toContain("msgpackr-extract: false");
    expect(workspacePolicy).not.toContain("set this to true or false");
    expect(allowBuildEntries(workspacePolicy)).toEqual({
      esbuild: "true",
      "msgpackr-extract": "false",
      sharp: "false",
      workerd: "false"
    });
    expect(workspacePolicy).toContain('qs: "6.15.2"');
    expect(workspacePolicy).toContain('uuid: "11.1.1"');
    expect(npmrc).toContain("save-exact=true");
    expect(npmrc).toContain("prefer-frozen-lockfile=true");
  });

  it("rejects SSRF-style private address URLs unless explicit localhost development access is requested", () => {
    [
      "https://127.0.0.1:5001/admin",
      "https://10.0.0.5/internal",
      "https://172.16.0.5/internal",
      "https://192.168.1.10/internal",
      "https://169.254.169.254/latest/meta-data",
      "https://[::1]/internal"
    ].forEach((url) => {
      expect(trustExternalUrl(url)).toMatchObject({ ok: false, reason: "private-address" });
      expect(safeExternalHref(url)).toBeNull();
    });

    expect(safeExternalHref("http://localhost:5173/status", { allowLocalhostHttp: true })).toBe(
      "http://localhost:5173/status"
    );
  });

  it("rejects IPv4-mapped IPv6 private address URLs", () => {
    [
      "https://[::ffff:127.0.0.1]/admin",
      "https://[::ffff:10.0.0.5]/internal",
      "https://[::ffff:172.16.0.5]/internal",
      "https://[::ffff:192.168.1.10]/internal",
      "https://[::ffff:169.254.169.254]/latest/meta-data",
      "https://[0:0:0:0:0:ffff:192.168.1.10]/internal"
    ].forEach((url) => {
      expect(trustExternalUrl(url)).toMatchObject({ ok: false, reason: "private-address" });
      expect(safeExternalHref(url)).toBeNull();
    });

    expect(trustExternalUrl("https://[::ffff:8.8.8.8]/dns")).toMatchObject({ ok: true });
  });

  it("removes encoded active-content vectors from rich text", () => {
    [
      '<a href="java&#x73;cript:alert(1)">encoded javascript</a>',
      '<img src="data:image/svg+xml,<svg onload=alert(1)>">',
      '<a href="file:///C:/Users/Wilson/token.txt">local file</a>',
      '<svg><a xlink:href="javascript:alert(1)">svg link</a></svg>',
      '<p style="background-image: url(javascript:alert(1))">styled text</p>'
    ].forEach((html) => {
      const sanitized = sanitizeRichText(html);
      const document = new DOMParser().parseFromString(sanitized, "text/html");
      const elements = Array.from(document.querySelectorAll("*"));
      const attributeText = elements
        .flatMap((element) =>
          Array.from(element.attributes).map((attribute) => `${attribute.name}=${attribute.value}`)
        )
        .join(" ");

      expect(sanitized).not.toMatch(/<\s*(script|style|svg|iframe|object|embed|link|meta)\b/i);
      expect(attributeText).not.toMatch(/\b(?:javascript|data|file):/i);
      expect(attributeText).not.toMatch(/\bon[a-z]+\s*=/i);
      expect(attributeText).not.toMatch(/\bstyle\s*=/i);
    });
  });

  it("redacts broad token, credential, and signed URL shapes before diagnostics cross boundaries", () => {
    const diagnostic = [
      "Authorization: Basic dXNlcjpzZWNyZXQ=",
      "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secret.signature",
      "github_pat_11SECRETSECRETSECRET",
      "glpat-SECRETSECRETSECRET",
      "bbt_SECRETSECRETSECRET",
      "pat=ado-secret",
      "client_secret=oauth-secret",
      "https://user:password@example.test/path?sig=signed-secret&safe=ok"
    ].join(" ");

    const redacted = redactSensitiveText(diagnostic);

    [
      "dXNlcjpzZWNyZXQ=",
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secret.signature",
      "github_pat_11SECRETSECRETSECRET",
      "glpat-SECRETSECRETSECRET",
      "bbt_SECRETSECRETSECRET",
      "ado-secret",
      "oauth-secret",
      "password@example",
      "signed-secret"
    ].forEach((secret) => {
      expect(redacted).not.toContain(secret);
    });
  });

  it("redacts unsafe stored errors from copied outbox diagnostics", () => {
    const jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secret.signature";
    const secretUrl = "https://user:password@example.test/path?sig=signed-secret";
    const entry = failOutboxEntry(
      createOutboxEntry({
        id: "outbox-1",
        operation: "task.addComment",
        payload: {
          itemId: "UX-12",
          markdownMessage: "Do not copy this body.",
          nested: {
            token: "payload-secret"
          }
        },
        idempotencyKey: "jira-cloud:UX-12:comment",
        correlationId: "correlation-1",
        createdAt: "2026-06-04T14:00:00.000Z",
        maxAttempts: 3
      }),
      {
        failedAt: "2026-06-04T14:01:00.000Z",
        error: `Provider rejected Authorization: Bearer ${jwt} from ${secretUrl}`
      }
    );

    const model = buildTaskOutboxReadModel([entry]);
    const diagnostic = model.entries[0]?.safeDiagnostic ?? "";

    expect(diagnostic).toContain("[redacted]");
    expect(diagnostic).not.toContain(jwt);
    expect(diagnostic).not.toContain("password@example");
    expect(diagnostic).not.toContain("signed-secret");
    expect(diagnostic).not.toContain("payload-secret");
    expect(model.entries[0]?.lastError).not.toContain(jwt);
  });

  it("rejects provider HTML responses and oversized JSON before parsing", async () => {
    const htmlFetcher = vi.fn<FetchLike>(async () =>
      okText("<script>steal()</script>", "text/html")
    );
    const oversizedFetcher = vi.fn<FetchLike>(async () =>
      okText(JSON.stringify({ value: "A".repeat(128) }), "application/json")
    );

    await expect(new EffectJsonHttpClient(htmlFetcher, "Provider").getJson("https://api.test"))
      .rejects.toMatchObject({ kind: "content-type" });
    await expect(
      new EffectJsonHttpClient(oversizedFetcher, "Provider").getJson("https://api.test", {
        maxResponseBytes: 32
      })
    ).rejects.toMatchObject({ kind: "payload" });
  });

  it("redacts GraphQL error details from unsafe provider responses", async () => {
    const secret = "ghp_SECRETSECRETSECRET";
    const fetcher = vi.fn<FetchLike>(async () =>
      okText(
        JSON.stringify({
          errors: [{ message: `Token ${secret} cannot read this object.` }]
        }),
        "application/json"
      )
    );

    const error = await new EffectGraphQlClient(fetcher, {
      endpoint: "https://api.example.test/graphql",
      provider: "GraphQL Provider"
    })
      .send("query {}", {})
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({ kind: "graphql" });
    expect(error instanceof Error ? error.message : String(error)).not.toContain(secret);
  });

  it("keeps the plugin UI HTML bundled without remote client-side script origins", () => {
    const html = readFileSync("src/app/ui.html", "utf8");
    const remoteScriptPattern = /<script[^>]+src=["']https?:\/\//i;

    expect(html).not.toMatch(remoteScriptPattern);
    expect(html).toContain('src="/src/app/index.tsx"');
  });

  it("avoids browser-side dynamic code execution and browser storage APIs in app/UI code", () => {
    const appSource = readSourceFiles(["src/app", "src/modules"])
      .filter((file) => !file.path.includes("code-generation"))
      .map((file) => file.content)
      .join("\n");

    [
      /\beval\s*\(/,
      /\bnew\s+Function\s*\(/,
      /\bdangerouslySetInnerHTML\b/,
      /\blocalStorage\b/,
      /\bsessionStorage\b/,
      /\bdocument\.cookie\b/
    ].forEach((pattern) => {
      expect(appSource).not.toMatch(pattern);
    });
  });

  it("does not ship token-shaped production source secrets", () => {
    const productionSource = readSourceFiles(["src", "manifest.json", "package.json"])
      .map((file) => file.content)
      .join("\n");

    [
      /\bgh[pousr]_[A-Za-z0-9_]{12,}\b/,
      /\bgithub_pat_[A-Za-z0-9_]{12,}\b/,
      /\bglpat-[A-Za-z0-9_-]{12,}\b/,
      /\bbbt_[A-Za-z0-9_-]{12,}\b/
    ].forEach((pattern) => {
      expect(productionSource).not.toMatch(pattern);
    });
  });
});

const okText = (body: string, contentType: string) => ({
  headers: {
    get: (name: string) => (name.toLowerCase() === "content-type" ? contentType : null)
  },
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => JSON.parse(body),
  text: async () => body
});

const allowBuildEntries = (workspacePolicy: string): Record<string, string> => {
  const lines = workspacePolicy.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === "allowBuilds:");

  expect(start, "allowBuilds section should exist").toBeGreaterThanOrEqual(0);

  const sectionLines: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === "") {
      break;
    }
    if (!line.startsWith("  ")) {
      break;
    }
    sectionLines.push(line);
  }

  const entries = sectionLines
    .map((line) => line.trim())
    .map((line) => {
      const [name, value] = line.split(":").map((part) => part.trim());

      expect(value, `${name} allowBuilds value must be an explicit boolean`).toMatch(/^(true|false)$/);

      return [name, value] as const;
    });

  return Object.fromEntries(entries);
};

const readSourceFiles = (paths: readonly string[]): readonly {
  readonly content: string;
  readonly path: string;
}[] =>
  paths.flatMap((path) => {
    const stats = statSync(path);
    if (stats.isFile()) {
      return [{ path, content: readFileSync(path, "utf8") }];
    }

    return readdirSync(path).flatMap((entry) => {
      const child = join(path, entry);
      const childStats = statSync(child);
      if (childStats.isDirectory()) {
        return readSourceFiles([child]);
      }

      return /\.(ts|tsx|html|json|mjs|cjs|yaml|yml)$/.test(child)
        ? [{ path: child, content: readFileSync(child, "utf8") }]
        : [];
    });
  });
