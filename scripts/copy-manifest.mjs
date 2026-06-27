import { copyFile, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

const root = process.cwd();
const dist = join(root, "dist");

await copyFile(join(root, "manifest.json"), join(dist, "manifest.json"));

const htmlPath = join(dist, "src", "app", "ui.html");
const html = await readFile(htmlPath, "utf8");
await writeFile(join(dist, "ui.html"), await inlineUiAssets(html, htmlPath), "utf8");

async function inlineUiAssets(html, htmlPath) {
  const htmlDir = dirname(htmlPath);
  let result = html;

  result = await replaceAsync(
    result,
    /<script\b([^>]*?)\bsrc=(["'])([^"']+)\2([^>]*)><\/script>/gi,
    async (_match, before, _quote, src, after) => {
      const script = await readFile(resolve(htmlDir, src), "utf8");
      const attributes = cleanInlineAttributes(`${before}${after}`);
      return `<script${attributes}>\n${escapeInlineScript(script)}\n</script>`;
    }
  );

  result = await replaceAsync(
    result,
    /<link\b([^>]*?)\brel=(["'])stylesheet\2([^>]*?)\bhref=(["'])([^"']+)\4([^>]*)>/gi,
    async (_match, before, _relQuote, middle, _hrefQuote, href, after) => {
      const css = await readFile(resolve(htmlDir, href), "utf8");
      const attributes = cleanInlineAttributes(`${before}${middle}${after}`);
      return `<style${attributes}>\n${escapeInlineStyle(css)}\n</style>`;
    }
  );

  return result;
}

function cleanInlineAttributes(attributes) {
  const cleaned = attributes.replace(/\s*\bcrossorigin(?:=(["'])[^"']*\1)?/gi, "").trim();
  return cleaned ? ` ${cleaned}` : "";
}

function escapeInlineScript(script) {
  return script.replace(/<\/script/gi, "<\\/script");
}

function escapeInlineStyle(css) {
  return css.replace(/<\/style/gi, "<\\/style");
}

async function replaceAsync(value, regex, replacer) {
  const replacements = [];
  value.replace(regex, (...args) => {
    replacements.push(Promise.resolve(replacer(...args)));
    return "";
  });

  const resolved = await Promise.all(replacements);
  let index = 0;
  return value.replace(regex, () => resolved[index++]);
}
