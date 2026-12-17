# https://github.com/casey/just

# Use zsh and fail fast on errors, unset variables, or failed pipeline commands.
set shell := ["zsh", "-eu", "-o", "pipefail", "-c"]

export PATH := justfile_directory() + "/node_modules/.bin:" + env_var('PATH')
# set dotenv-load := true

# List the available recipes.
_:
  @just --list

# Bundle the extension into dist/.
compile:
  node scripts/build.ts

# Install dependencies from the npm lockfile.
deps:
  npm ci

# Install dependencies, build the VSIX, and install it into Insiders (default) or Stable.
install target="insiders": deps package
  @case "{{target}}" in \
    vscode) code --install-extension browser-dark-mode.vsix --force ;; \
    insiders) code-insiders --install-extension browser-dark-mode.vsix --force ;; \
    *) echo "target must be vscode or insiders" >&2; exit 2 ;; \
  esac

# Build the extension and package it as browser-dark-mode.vsix.
package: compile
  vsce package --allow-missing-repository --out browser-dark-mode.vsix

# Publish a compiled extension from an OIDC-enabled CI job.
publish: compile
  vsce publish --oidc

# Test, package, then release major, minor, or patch without prompting: commit all changes, push, tag, and publish.
release *ARGS: test package
  node scripts/release.ts {{ARGS}}

# Run the Node tests directly from TypeScript source.
test:
  node --import ./scripts/test-resolver.ts --test src/test/*.test.ts

# Check TypeScript types without emitting files.
typecheck:
  tsc --noEmit

# Remove the extension but keep the user configuration.
uninstall target="insiders":
  @case "{{target}}" in \
    vscode) code --uninstall-extension btekcc.vscode-browser-dark-mode ;; \
    insiders) code-insiders --uninstall-extension btekcc.vscode-browser-dark-mode ;; \
    *) echo "target must be vscode or insiders" >&2; exit 2 ;; \
  esac
