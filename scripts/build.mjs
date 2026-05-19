import { build, context } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const watch = process.argv.includes("--watch");

// Figma's plugin sandbox uses an older JS parser that rejects ES2020 syntax
// (??, ?., etc). Target es2017 so esbuild transpiles those down. The UI runs
// in a normal browser webview and can stay on es2020.
const sandboxOptions = {
  entryPoints: [resolve(root, "src/code.ts")],
  outfile: resolve(root, "dist/code.js"),
  bundle: true,
  target: "es2017",
  format: "iife",
  logLevel: "info",
};

const uiScriptOptions = {
  entryPoints: [resolve(root, "src/ui/main.ts")],
  outfile: resolve(root, "dist/ui.js"),
  bundle: true,
  target: "es2020",
  format: "iife",
  logLevel: "info",
};

async function inlineUi() {
  const html = await readFile(resolve(root, "src/ui/index.html"), "utf8");
  const css = await readFile(resolve(root, "src/ui/main.css"), "utf8");
  const js = await readFile(resolve(root, "dist/ui.js"), "utf8");
  const inlined = html
    .replace(
      /<link rel="stylesheet" href="\.\/main\.css"\s*\/?>/,
      `<style>${css}</style>`,
    )
    .replace(
      /<script src="\.\/main\.js"><\/script>/,
      `<script>${js}</script>`,
    );
  await writeFile(resolve(root, "dist/ui.html"), inlined, "utf8");
}

await mkdir(resolve(root, "dist"), { recursive: true });

if (watch) {
  const sandboxCtx = await context(sandboxOptions);
  const uiCtx = await context({
    ...uiScriptOptions,
    plugins: [
      {
        name: "inline-ui",
        setup(b) {
          b.onEnd(async (result) => {
            if (result.errors.length === 0) await inlineUi();
          });
        },
      },
    ],
  });
  await Promise.all([sandboxCtx.watch(), uiCtx.watch()]);
  console.log("watching for changes…");
} else {
  await Promise.all([build(sandboxOptions), build(uiScriptOptions)]);
  await inlineUi();
  console.log("build complete");
}
