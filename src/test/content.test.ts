/** Exercise the page adapter without loading the DOM-dependent library in Node. */
import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { buildSync } from "esbuild";
import { defaults } from "../config";

test("blocked styles skip the engine and leave no probe; a later supported page can enable and disable", () => {
  const bundle = buildSync({
    entryPoints: ["src/content.ts"],
    bundle: true,
    external: ["darkreader"],
    format: "iife",
    globalName: "darkMode",
    write: false,
  });
  let active = false;
  let attached = false;
  let supported = false;
  const warnings: string[] = [];
  const adapter: typeof import("../content") = runInNewContext(`${bundle.outputFiles[0].text}\ndarkMode`, {
    require: () => ({
      setFetchMethod() {},
      isEnabled: () => active,
      enable() { active = true; },
      disable() { active = false; },
    }),
    document: {
      head: { append() { attached = true; } },
      createElement: () => ({
        get sheet() { return attached && supported ? {} : null; },
        remove() { attached = false; },
      }),
    },
    console: { warn: (message: string) => warnings.push(message) },
  });
  adapter.enable(defaults);
  assert.equal(active, false);
  assert.equal(attached, false);
  assert.equal(warnings.length, 1);
  supported = true;
  adapter.enable(defaults);
  assert.equal(active, true);
  assert.equal(attached, false);
  adapter.disable();
  assert.equal(active, false);
});
