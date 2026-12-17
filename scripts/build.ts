/** Bundles the VS Code host and the standalone page script separately. */
import { build } from "esbuild";
import { copyFile, rm } from "node:fs/promises";

await rm("dist", { recursive: true, force: true });
await build({
  entryPoints: ["src/content.ts"],
  outfile: "dist/content.js",
  bundle: true,
  platform: "browser",
  target: "es2022",
  format: "iife",
  globalName: "darkMode",
  // Keep Dark Reader's chrome.runtime stubs inside the injector's function scope.
  banner: { js: "var darkReaderChrome = {};" },
  define: { chrome: "darkReaderChrome", "window.chrome": "darkReaderChrome" },
  sourcemap: true,
});
await copyFile("node_modules/darkreader/LICENSE", "dist/darkreader.LICENSE.txt");

await build({
  entryPoints: ["src/extension.ts"],
  outfile: "dist/extension.js",
  bundle: true,
  platform: "node",
  target: "node20",
  format: "esm",
  external: ["vscode"],
  sourcemap: true,
});
