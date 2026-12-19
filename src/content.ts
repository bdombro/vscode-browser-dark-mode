/** Runs in the page. All resource requests use the page's normal fetch permissions. */
import * as DarkReader from "darkreader";
import type { Theme } from "./config";
import { contrastCSS, watchContrast } from "./contrast";

DarkReader.setFetchMethod((url) => window.fetch(url));
let waitingForHead: MutationObserver | undefined;
let stopContrast: (() => void) | undefined;

function applyTheme(theme: Theme): void {
  // Dark Reader assumes every generated style has a sheet, even when CSP blocks it.
  const style = document.createElement("style");
  style.textContent = ":root {}";
  document.head.append(style);
  const supported = Boolean(style.sheet);
  style.remove();
  if (!supported) {
    console.warn("[Browser Dark Mode] This page blocks inline styles. Skipping Dark Reader.");
    return;
  }
  DarkReader.enable(theme, { css: contrastCSS(theme) });
  stopContrast = watchContrast();
}

export function enable(theme: Theme): void {
  stopContrast?.();
  stopContrast = undefined;
  waitingForHead?.disconnect();
  if (document.head) {
    applyTheme(theme);
    return;
  }
  // On document-start even document.documentElement may not exist yet.
  waitingForHead = new MutationObserver(() => {
    if (!document.head) return;
    waitingForHead?.disconnect();
    waitingForHead = undefined;
    applyTheme(theme);
  });
  waitingForHead.observe(document, { childList: true, subtree: true });
}

export function disable(): void {
  stopContrast?.();
  stopContrast = undefined;
  waitingForHead?.disconnect();
  waitingForHead = undefined;
  if (DarkReader.isEnabled()) DarkReader.disable();
}
