# VS Code Browser Dark Mode

Apply [Dark Reader's Dynamic mode](https://github.com/darkreader/darkreader) to pages in VS Code's integrated browser. Toggle it without reloading the page or changing your editor theme.

## Install

Requires VS Code Desktop 1.109 or later and [Browser JS/CSS Injector](https://github.com/bdombro/vscode-browser-js-css-injector) with content script support. Injector 0.1.3 does not include that API. Until a compatible release is available, install a build with the API first.

1. From each checkout, run `just install` for Insiders or `just install vscode` for Stable, **injector first**, then Dark Mode. Local builds use Node.js 26, [just](https://github.com/casey/just) and zsh.
2. If the injector isn't connected, run **Browser Injector: Enable Debugging Port**, then quit VS Code completely and reopen it. The port lets other local processes inspect and control browser tabs and VS Code windows. Keep it local and don't forward it.
3. Open an HTTP or HTTPS page in the integrated browser. Dark mode starts enabled. Run **Browser Dark Mode: Toggle** to switch it off or back on across windows.

## Configure

Run **Browser Dark Mode: Open Configuration**. Saving updates open tabs. The default file is `~/.config/vscode-browser-injector/extensions/dark-reader/config.json`. A user-level `browserInjector.snippetsDir` setting replaces the part before `extensions/`.

```json
{
  "enabled": true,
  "brightness": 100,
  "contrast": 90,
  "darkSchemeBackgroundColor": "#0d0e10",
  "sepia": 10,
  "exclude": []
}
```

To darken backgrounds without boosting contrast across the page, lower `darkSchemeBackgroundColor` (a `#RRGGBB` color). Dark Reader applies brightness, contrast and sepia to this base color, so the displayed shade can differ. Brightness and contrast are non-negative percentages. Sepia ranges from 0 to 100.

To leave a site and part of another site alone, set `"exclude": ["github.com", "example.org/admin"]`. The injector's [URL patterns](https://github.com/bdombro/vscode-browser-js-css-injector#target-pages) apply, including on same-page navigation. Invalid edits leave the last working settings active.

## Deviations from Dark Reader

### Automatic canvas and icon corrections

Dark Reader can darken a background without changing the pixels drawn over it. Browser Dark Mode checks for two cases:

- **Canvas drawings:** When Dark Reader turns a light inline background dark, we check canvases as they approach and enter view for dark text or line art on mostly transparent pixels.
- **Sprite icons:** When a small box shows part of a larger CSS image, we check just the visible portion. This also works for icons in newly opened menus.

We invert the drawing or icon for display only, without editing the document. The checks favor dark, nearly monochrome content and skip unreadable images. They can still miss an icon or change the colors of a picture drawn on the same canvas as text.

### Upstream site rules

We use the bundled [Dark Reader API](https://github.com/darkreader/darkreader#using-dark-reader-on-a-website), not the Chrome extension. We don't currently load its [site-specific fixes](https://github.com/darkreader/darkreader/blob/main/src/config/dynamic-theme-fixes.config). We've deferred that ruleset because the automatic checks worked well on the document text, toolbar and menus we tested in Google Docs. Other sites may still need their own fixes.

## Limits

- Only the top frame is themed. A new tab may briefly show its original colors.
- Dark Mode skips pages that block inline styles. Cross-origin stylesheets that the page can't read may stay light. Dark Mode uses ordinary page fetches, not a privileged network proxy.
- Sprite checks may load the image again. Cross-origin images must allow the page to read them.

See [Architecture and development](docs/architecture.md) for builds, tests and packaging.
