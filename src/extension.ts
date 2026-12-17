/** Owns the user config and registers Dark Reader with the local Browser Injector. */
import * as vscode from "vscode";
import { readFile, writeFile } from "node:fs/promises";
import { defaults, formatConfig, parseConfig, type Theme } from "./config";

interface Options {
  /** Top-level page patterns. */
  matches: string[];
  /** User exceptions, interpreted by Browser Injector. */
  excludes: string[];
  /** Only theme values are passed to Dark Reader. */
  config: Theme;
}

interface Registration extends vscode.Disposable {
  /** Replace settings for existing and future tabs. */
  update(options: Options): void;
}

interface BrowserInjector {
  /** Returns a local user directory, independent of the workspace. */
  getConfigDirectory(id: string): vscode.Uri;
  /** Returns a handle owned by this extension host. */
  registerContentScript(script: Options & { id: string; source: string }): Registration;
}

const injectorId = "btekcc.vscode-browser-js-css-injector";

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const injector = await vscode.extensions.getExtension<BrowserInjector>(injectorId)?.activate();
  if (!injector?.registerContentScript || !injector.getConfigDirectory) {
    throw new Error("Browser Dark Mode needs a newer Browser JS/CSS Injector with content script support.");
  }
  const directory = injector.getConfigDirectory("dark-reader");
  const file = vscode.Uri.joinPath(directory, "config.json");
  const bundle = await readFile(context.asAbsolutePath("dist/content.js"), "utf8");
  const source = `${bundle}\nreturn darkMode;`;
  let registration: Registration | undefined;
  let revision = 0;

  async function ensureConfig(): Promise<void> {
    await vscode.workspace.fs.createDirectory(directory);
    try {
      await writeFile(file.fsPath, formatConfig(defaults), { flag: "wx" });
    } catch (error) {
      if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
    }
  }

  function stop(): void {
    revision++;
    registration?.dispose();
    registration = undefined;
  }

  const reload = async (): Promise<void> => {
    const request = ++revision;
    try {
      const { enabled, exclude, ...config } = parseConfig(await readFile(file.fsPath, "utf8"));
      if (request !== revision) return;
      if (!enabled) return stop();
      const options = { matches: ["*"], excludes: exclude, config };
      if (registration) registration.update(options);
      else registration = injector.registerContentScript({ id: context.extension.id, source, ...options });
    } catch (error) {
      if (request !== revision) return;
      void vscode.window.showErrorMessage(`Browser Dark Mode: Could not apply ${file.fsPath}: ${error}`);
    }
  };

  await ensureConfig();
  const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(directory, "config.json"));
  context.subscriptions.push(
    { dispose: stop },
    watcher,
    watcher.onDidCreate(reload),
    watcher.onDidChange(reload),
    watcher.onDidDelete(stop),
    vscode.commands.registerCommand("browserDarkMode.openConfig", async () => {
      await ensureConfig();
      await vscode.window.showTextDocument(file);
    }),
    vscode.commands.registerCommand("browserDarkMode.toggle", async () => {
      if (vscode.workspace.textDocuments.some((doc) => doc.uri.fsPath === file.fsPath && doc.isDirty)) {
        void vscode.window.showWarningMessage("Save your Browser Dark Mode configuration before toggling.");
        return;
      }
      await ensureConfig();
      const config = parseConfig(await readFile(file.fsPath, "utf8"));
      await writeFile(file.fsPath, formatConfig({ ...config, enabled: !config.enabled }));
      await reload();
    }),
  );
  await reload();
}
