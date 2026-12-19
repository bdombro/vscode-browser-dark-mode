# Architecture and development

Browser Dark Mode is a UI-side VS Code extension. Browser JS/CSS Injector owns the DevTools connection, tab selection, URL matching and script delivery. Dark Mode owns its commands, user file and bundled Dynamic engine.

## Lifecycle

Each window watches the same [configuration](../README.md#configure). The first window creates the file without overwriting existing settings. Enabling registers a script in every extension host, but only the injector's elected leader delivers it. A valid edit replaces the active settings. Disabling or deleting the file disposes the registration. Use `enabled: false` to stay off across restarts, since activation recreates a missing file.

The page bundle waits for the document head if needed. Dark Reader observes later CSS changes. For [canvas and icon corrections](../README.md#automatic-canvas-and-icon-corrections), the page script checks canvas tiles as they approach and enter the viewport, including during scrolls inside an editor. It rechecks visible canvases every 750 ms because drawing doesn't mutate the DOM. It batches sprite checks on animation frames and caches results by sheet, crop and background. Excluding the URL or disabling the add-on stops both checks, removes their markers and calls Dark Reader's `disable()` to remove the theme.

The build keeps the library's `chrome.runtime` shim local to the script and includes its MIT license in the VSIX.

## Development

From the repository root with Node.js 26, just and zsh:

```sh
just deps
just typecheck
just test
just package
```

`just compile` bundles the host and page script separately with esbuild. `just package` also writes `browser-dark-mode.vsix`. [Local install](../README.md#install) rebuilds from the lockfile.

For a smoke test, open a light page with the injector connected. Toggle off and back on without reloading. Add the host to `exclude`, save, and confirm the page returns to its original colors. Remove the exclusion and reload to check future documents too.

## Release

Add changes under `[Unreleased]` in [CHANGELOG.md](../CHANGELOG.md). `just release patch` (also `minor` or `major`) tests, packages, bumps the version, dates those notes, **commits all changes and pushes the branch and tag** without prompting. The tag triggers [Marketplace publishing](../.github/workflows/publish-marketplace.yml), which requires publisher OIDC setup.
