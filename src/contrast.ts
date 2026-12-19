/** Correct low-contrast canvas drawings and clipped CSS sprites without changing their source pixels. */
import type { Theme } from "./config";

const marker = "data-browser-dark-mode-invert";
type Kind = "canvas" | "sprite";

export function contrastCSS(theme: Theme): string {
  const filter = (contrast: number) =>
    `invert(1) hue-rotate(180deg) brightness(${theme.brightness}%) contrast(${contrast}%) sepia(${theme.sepia}%)`;
  return `
    :where([${marker}="canvas"]) { filter: ${filter(Math.max(0, theme.contrast - 10))}; }
    :where([${marker}="sprite"]) { filter: ${filter(theme.contrast)}; }
  `;
}

function luminance(r: number, g: number, b: number): number {
  const linear = (c: number) => c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** Compare alpha-weighted ink against the backdrop's relative luminance (0 to 1). */
export function needsInversion(pixels: Uint8ClampedArray, kind: Kind, background: number): boolean {
  let clear = 0;
  let ink = 0;
  let dark = 0;
  let colored = 0;
  let bright = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3] / 255;
    if (alpha < 0.04) {
      clear++;
      continue;
    }
    ink += alpha;
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    const high = Math.max(r, g, b);
    const light = luminance(r, g, b);
    if (light > 0.3) bright += alpha;
    if (high - Math.min(r, g, b) > 30) {
      colored += alpha;
      continue;
    }
    if (kind === "canvas" && high >= 110) continue;
    const contrast = (Math.max(light, background) + 0.05) / (Math.min(light, background) + 0.05);
    if (contrast < (kind === "canvas" ? 4.5 : 3) &&
        (luminance(255 - r, 255 - g, 255 - b) + 0.05) / (background + 0.05) > 4.5) {
      dark += alpha;
    }
  }
  const transparent = clear / (pixels.length / 4);
  if (kind === "sprite") return transparent >= 0.35 && ink > 4 && dark >= ink * 0.9;
  // A tile boundary can concentrate links and gray dividers alongside otherwise dark text.
  return transparent >= 0.75 && ink >= 16 && dark >= ink * 0.7 && colored <= ink * 0.2 && bright <= ink * 0.1;
}

function rgb(color: string): [number, number, number] | undefined {
  const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color);
  if (match) return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function wasLight(el: Element): boolean {
  if (!(el instanceof HTMLElement) || !el.hasAttribute("data-darkreader-inline-bgcolor")) return false;
  // Dark Reader encodes the original color in the variable name, even for named CSS colors.
  const value = el.style.getPropertyValue("--darkreader-inline-bgcolor");
  const hex = /^var\(--darkreader-background-([0-9a-f]{6}),/i.exec(value)?.[1];
  return !!hex && [0, 2, 4].every((i) => parseInt(hex.slice(i, i + 2), 16) >= 180);
}

/** Reject ambiguous backgrounds and filters already applied by the page or Dark Reader. */
function backgroundOf(target: Element, kind: Kind): number | undefined {
  let background: number | undefined;
  for (let el: Element | null = target; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (style.visibility !== "visible" || style.opacity === "0") return;
    if (style.filter !== "none" && !(el === target && el.hasAttribute(marker))) return;
    if (background !== undefined) continue;
    if (style.backgroundImage !== "none") return;
    if (style.backgroundColor === "rgba(0, 0, 0, 0)") continue;
    const color = rgb(style.backgroundColor);
    if (!color || Math.max(...color) > 80 || el === target) return;
    if (kind === "canvas" && !wasLight(el)) return;
    background = luminance(...color);
  }
  return background;
}

/** Start after Dark Reader enables its theme. The returned function removes all page state we own. */
export function watchContrast(): () => void {
  const scratch = document.createElement("canvas");
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    console.warn("[Browser Dark Mode] Canvas sampling unavailable. Skipping contrast corrections.");
    return () => {};
  }
  const marked = new Set<Element>();
  const sheets = new Map<string, HTMLImageElement>();
  const crops = new Map<string, boolean>();
  const unreadable = new WeakSet<HTMLCanvasElement>();
  const proximity = new WeakMap<HTMLCanvasElement, "near" | "visible">();
  const pending = new Set<Element>();
  let frame = 0;
  let canvasFrame = 0;

  function mark(el: Element, kind?: Kind): void {
    if (kind && !marked.has(el)) {
      marked.add(el);
      el.setAttribute(marker, kind);
    } else if (!kind && marked.delete(el)) {
      el.removeAttribute(marker);
    }
  }

  const checkCanvases = (enteringOnly = false): void => {
    if (document.hidden) return;
    for (const canvas of document.getElementsByTagName("canvas")) {
      const box = canvas.getBoundingClientRect();
      if (box.width < 100 || box.height < 40 || !canvas.width || !canvas.height) {
        proximity.delete(canvas);
        mark(canvas);
        continue;
      }
      // Sample a tile ahead of the viewport, then again on entry in case it was blank.
      const margin = Math.min(box.height, innerHeight / 2);
      if (box.bottom <= -margin || box.top >= innerHeight + margin || box.right <= 0 || box.left >= innerWidth) {
        proximity.delete(canvas);
        continue;
      }
      const visible = box.bottom > 0 && box.top < innerHeight;
      const previous = proximity.get(canvas);
      proximity.set(canvas, visible ? "visible" : "near");
      if (!visible && previous) continue;
      if (visible && enteringOnly && previous === "visible") continue;
      const bg = backgroundOf(canvas, "canvas");
      if (bg === undefined) {
        mark(canvas);
        continue;
      }
      // Resizing also resets origin cleanliness after sampling a cross-origin drawing.
      scratch.width = scratch.height = 128;
      try {
        ctx.drawImage(canvas, 0, 0, 128, 128);
        const pixels = ctx.getImageData(0, 0, 128, 128).data;
        mark(canvas, needsInversion(pixels, "canvas", bg) ? "canvas" : undefined);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === "SecurityError")) throw error;
        mark(canvas);
        if (!unreadable.has(canvas)) console.warn("[Browser Dark Mode] Skipping cross-origin canvas.");
        unreadable.add(canvas);
      }
    }
  };

  const isDarkSprite = (el: Element): boolean => {
    const parent = el.parentElement;
    if (!parent || parent.childElementCount !== 1 || el.childElementCount || el.textContent?.trim()) return false;
    const url = /^url\("(https?:\/\/[^"]+)"\)$/.exec(getComputedStyle(el).content)?.[1];
    if (!url || !["hidden", "clip"].includes(getComputedStyle(parent).overflow)) return false;
    const box = parent.getBoundingClientRect();
    if (box.width < 10 || box.height < 10 || box.width > 48 || box.height > 48) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width * rect.height < 4 * box.width * box.height ||
        rect.left > box.left + 0.5 || rect.top > box.top + 0.5 ||
        rect.right < box.right - 0.5 || rect.bottom < box.bottom - 0.5) return false;
    const bg = backgroundOf(el, "sprite");
    if (bg === undefined) return false;
    const image = sheets.get(url);
    if (!image) {
      const sheet = new Image();
      sheets.set(url, sheet);
      sheet.crossOrigin = "anonymous";
      sheet.referrerPolicy = "no-referrer";
      sheet.onload = refresh;
      sheet.onerror = () => console.warn("[Browser Dark Mode] Could not read sprite sheet. Skipping it.");
      sheet.src = url;
      return false;
    };
    if (!image.complete || !image.naturalWidth) return false;
    const x = Math.round(box.left - rect.left), y = Math.round(box.top - rect.top);
    const w = Math.round(box.width), h = Math.round(box.height);
    const key = [url, x, y, w, h, rect.width, rect.height, bg].join("|");
    const cached = crops.get(key);
    if (cached !== undefined) return cached;
    scratch.width = w;
    scratch.height = h;
    ctx.drawImage(image, -x, -y, rect.width, rect.height);
    const result = needsInversion(ctx.getImageData(0, 0, w, h).data, "sprite", bg);
    crops.set(key, result);
    return result;
  }

  function flush(): void {
    frame = 0;
    for (const el of marked) {
      if (!el.isConnected || (!el.matches("canvas") && !el.matches(":only-child"))) mark(el);
    }
    const selector = ":only-child:not(canvas)";
    const candidates = new Set<Element>();
    for (const root of pending) {
      if (!root.isConnected) continue;
      let ancestor = root.parentElement;
      while (ancestor && !pending.has(ancestor)) ancestor = ancestor.parentElement;
      if (ancestor) continue;
      if (root.matches(selector)) candidates.add(root);
      for (const child of root.querySelectorAll(selector)) candidates.add(child);
    }
    pending.clear();
    // Finish geometry reads before changing any filters.
    const matches = new Set([...candidates].filter(isDarkSprite));
    for (const el of candidates) mark(el, matches.has(el) ? "sprite" : undefined);
  }

  function queue(root?: Element): void {
    if (root) pending.add(root);
    if (!frame) frame = requestAnimationFrame(flush);
  }
  function refresh(): void {
    queue(document.documentElement);
    queueCanvases();
  }
  function queueCanvases(): void {
    if (canvasFrame || !document.getElementsByTagName("canvas").length) return;
    canvasFrame = requestAnimationFrame(() => {
      canvasFrame = 0;
      checkCanvases(true);
    });
  }
  const observer = new MutationObserver((records) => {
    for (const { target, type, addedNodes } of records) {
      if (!(target instanceof Element) || target.closest("head, style, script")) continue;
      // Virtualized editors can insert a new tile after the scroll frame.
      if (type === "childList" && addedNodes.length) queueCanvases();
      if (type === "childList" && target.childElementCount > 1) {
        for (const node of addedNodes) if (node instanceof Element) pending.add(node);
        queue();
      } else {
        queue(target);
      }
    }
  });
  observer.observe(document.documentElement, {
    subtree: true, childList: true, attributes: true, attributeFilter: ["style", "class", "hidden", "open"],
  });
  window.addEventListener("resize", refresh);
  // Element scroll events (including nested editors) don't bubble.
  window.addEventListener("scroll", queueCanvases, true);
  refresh();
  // Canvas redraws don't produce DOM mutations.
  const timer = window.setInterval(checkCanvases, 750);
  checkCanvases();
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", refresh);
    window.removeEventListener("scroll", queueCanvases, true);
    window.clearInterval(timer);
    cancelAnimationFrame(frame);
    cancelAnimationFrame(canvasFrame);
    for (const image of sheets.values()) image.onload = image.onerror = null;
    for (const el of marked) mark(el);
  };
}
