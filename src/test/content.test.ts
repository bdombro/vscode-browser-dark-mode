/** Exercise the page adapter without loading the DOM-dependent library in Node. */
import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { buildSync } from "esbuild";
import { defaults } from "../config";
import { needsInversion } from "../contrast";

test("only sparse, predominantly dark canvas drawings on dark backgrounds qualify", () => {
  const pixels = new Uint8ClampedArray(4 * 100);
  assert.equal(needsInversion(pixels, "canvas", 0.02), false);
  for (let i = 0; i < 20; i++) pixels.set([12, 12, 12, 255], i * 4);
  assert.equal(needsInversion(pixels, "canvas", 0.02), true);
  assert.equal(needsInversion(pixels, "canvas", 0.8), false);
  for (let i = 0; i < 3; i++) pixels.set([240, 240, 240, 255], i * 4);
  assert.equal(needsInversion(pixels, "canvas", 0.02), false);
  pixels.fill(0);
  for (let i = 0; i < 26; i++) pixels[i * 4 + 3] = 255;
  assert.equal(needsInversion(pixels, "canvas", 0.02), false);
});

test("gray headings and a minority of links and dividers don't leave a whole text tile dark", () => {
  const pixels = new Uint8ClampedArray(4 * 1000);
  const background = 0.0103; // #191a1b
  for (let i = 0; i < 100; i++) pixels.set([102, 102, 102, 255], i * 4);
  assert.equal(needsInversion(pixels, "canvas", background), true);
  assert.equal(needsInversion(pixels, "sprite", background), false);

  for (let i = 0; i < 65; i++) pixels.set([0, 0, 0, 255], i * 4);
  for (let i = 74; i < 87; i++) pixels.set([136, 136, 136, 255], i * 4);
  for (let i = 87; i < 100; i++) pixels.set([17, 85, 204, 255], i * 4);
  assert.equal(needsInversion(pixels, "canvas", background), true);
  for (let i = 74; i < 87; i++) pixels.set([17, 85, 204, 255], i * 4);
  assert.equal(needsInversion(pixels, "canvas", background), false);
});

test("sprite sampling ignores opaque tiles, colorful artwork and already legible icons", () => {
  const pixels = new Uint8ClampedArray(4 * 100);
  for (const [color, match] of [
    [[65, 65, 65, 255], true],
    [[210, 10, 10, 255], false],
    [[240, 240, 240, 255], false],
    [[0, 0, 0, 0], false],
  ] as const) {
    for (let i = 0; i < 40; i++) pixels.set(color, i * 4);
    assert.equal(needsInversion(pixels, "sprite", 0.02), match);
  }
  for (let i = 0; i < 100; i++) pixels.set([45, 45, 45, 255], i * 4);
  assert.equal(needsInversion(pixels, "sprite", 0.02), false);
});

test("scrolling samples an approaching tile and checks it again on entry without polling every frame", () => {
  const bundle = buildSync({
    entryPoints: ["src/contrast.ts"], bundle: true, format: "iife", globalName: "contrast", write: false,
  });
  let top = 1200;
  let reads = 0;
  let corrected = false;
  let scroll: (() => void) | undefined;
  const frames = new Map<number, () => void>();
  let id = 0;
  const paint = () => {
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) callback();
  };
  class Backdrop {
    style = { getPropertyValue: () => "var(--darkreader-background-ffffff, #191a1b)" };
    hasAttribute() { return true; }
  }
  const canvas = {
    width: 400, height: 200, parentElement: new Backdrop(),
    getBoundingClientRect: () => ({ top, bottom: top + 200, left: 0, right: 400, width: 400, height: 200 }),
    setAttribute() { corrected = true; },
    removeAttribute() { corrected = false; },
  };
  const pixels = new Uint8ClampedArray(100 * 4);
  const context = {
    drawImage() { reads++; },
    getImageData: () => ({ data: pixels }),
  };
  const { watchContrast }: typeof import("../contrast") = runInNewContext(`${bundle.outputFiles[0].text}\ncontrast`, {
    innerHeight: 800, innerWidth: 1000, HTMLElement: Backdrop,
    document: {
      createElement: () => ({ getContext: () => context }),
      getElementsByTagName: () => [canvas],
    },
    window: {
      addEventListener(name: string, fn: () => void, capture: boolean) { if (name === "scroll" && capture) scroll = fn; },
      removeEventListener(name: string, fn: () => void, capture: boolean) { if (capture && fn === scroll) scroll = undefined; },
      setInterval() {}, clearInterval() {},
    },
    getComputedStyle: (el: object) => ({
      visibility: "visible", filter: "none", backgroundImage: "none",
      backgroundColor: el === canvas ? "rgba(0, 0, 0, 0)" : "rgb(25, 26, 27)",
    }),
    requestAnimationFrame(fn: () => void) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(key: number) { frames.delete(key); },
    MutationObserver: class { observe() {} disconnect() {} },
  });
  const stop = watchContrast();
  paint();
  assert.equal(reads, 0);
  top = 900;
  scroll?.();
  paint();
  assert.equal(reads, 1);
  for (let i = 0; i < 20; i++) pixels[i * 4 + 3] = 255;
  top = 790;
  scroll?.();
  paint();
  assert.equal(corrected, true);
  scroll?.();
  paint();
  assert.equal(reads, 2);
  stop();
  assert.equal(scroll, undefined);
  assert.equal(corrected, false);
});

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
  let polling = false;
  let observing = false;
  const warnings: string[] = [];
  const adapter: typeof import("../content") = runInNewContext(`${bundle.outputFiles[0].text}\ndarkMode`, {
    require: () => ({
      setFetchMethod() {},
      isEnabled: () => active,
      enable() { active = true; },
      disable() { active = false; },
    }),
    window: {
      addEventListener() {},
      removeEventListener() {},
      setInterval() { polling = true; return 1; },
      clearInterval() { polling = false; },
    },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    MutationObserver: class {
      observe() { observing = true; }
      disconnect() { observing = false; }
    },
    document: {
      head: { append() { attached = true; } },
      getElementsByTagName: () => [],
      createElement: (tag: string) => tag === "canvas" ? { getContext: () => ({}) } : ({
        get sheet() { return attached && supported ? {} : null; },
        remove() { attached = false; },
      }),
    },
    console: { warn: (message: string) => warnings.push(message) },
  });
  adapter.enable(defaults);
  assert.equal(active, false);
  assert.equal(polling || observing, false);
  assert.equal(attached, false);
  assert.equal(warnings.length, 1);
  supported = true;
  adapter.enable(defaults);
  assert.equal(active, true);
  assert.equal(polling && observing, true);
  assert.equal(attached, false);
  adapter.disable();
  assert.equal(active, false);
  assert.equal(polling || observing, false);
});
