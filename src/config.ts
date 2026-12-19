/** Validates the shared config before any settings reach a browser tab. */
export interface Theme {
  /** Brightness as a percentage. */
  brightness: number;
  /** Contrast as a percentage. */
  contrast: number;
  /** Base background before Dark Reader applies brightness, contrast and sepia. */
  darkSchemeBackgroundColor: string;
  /** Sepia tint, from 0 to 100. */
  sepia: number;
}

export interface Config extends Theme {
  /** When false, unregister the page script entirely. */
  enabled: boolean;
  /** Browser Injector URL patterns to leave untouched. */
  exclude: string[];
}

export const defaults: Config = {
  enabled: true,
  brightness: 100,
  contrast: 90,
  darkSchemeBackgroundColor: "#0d0e10",
  sepia: 10,
  exclude: [],
};

export function parseConfig(source: string): Config {
  const value: unknown = JSON.parse(source);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Expected a JSON object.");
  }
  for (const key of Object.keys(value)) {
    if (!Object.hasOwn(defaults, key)) throw new Error(`Unknown setting: ${key}`);
  }
  const config = { ...defaults, ...value };
  if (typeof config.enabled !== "boolean") throw new Error("enabled must be true or false.");
  for (const key of ["brightness", "contrast", "sepia"] as const) {
    if (!Number.isFinite(config[key]) || config[key] < 0) {
      throw new Error(`${key} must be a non-negative number.`);
    }
  }
  if (config.sepia > 100) throw new Error("sepia cannot exceed 100.");
  if (typeof config.darkSchemeBackgroundColor !== "string" || !/^#[0-9a-f]{6}$/i.test(config.darkSchemeBackgroundColor)) {
    throw new Error("darkSchemeBackgroundColor must be a #RRGGBB color.");
  }
  if (!Array.isArray(config.exclude) || config.exclude.some((item) => typeof item !== "string" || !item.trim())) {
    throw new Error("exclude must be a list of non-empty URL patterns.");
  }
  return { ...config, exclude: config.exclude.map((item) => item.trim()) };
}

export function formatConfig(config: Config): string {
  return `${JSON.stringify(config, null, 2)}\n`;
}
