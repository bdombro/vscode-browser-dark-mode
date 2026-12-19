/** User settings stay editable without changing the page bundle. */
import assert from "node:assert/strict";
import test from "node:test";
import { defaults, formatConfig, parseConfig } from "../config";

test("partial settings preserve false, zero and URL exclusions through a toggle", () => {
  const config = parseConfig('{"enabled":false,"sepia":0,"exclude":[" example.com/private "]}');
  assert.deepEqual(config, { ...defaults, enabled: false, sepia: 0, exclude: ["example.com/private"] });
  assert.deepEqual(parseConfig(formatConfig({ ...config, enabled: true })), { ...config, enabled: true });
});

test("a background override survives a toggle without changing contrast", () => {
  const config = parseConfig('{"contrast":85,"darkSchemeBackgroundColor":"#0A101b"}');
  const toggled = parseConfig(formatConfig({ ...config, enabled: false }));
  assert.equal(toggled.darkSchemeBackgroundColor, "#0A101b");
  assert.equal(toggled.contrast, 85);
});

test("invalid edits fail rather than silently applying a different theme or scope", () => {
  for (const source of [
    "{", "[]", "null", '{"enabled":"false"}', '{"brightness":-1}', '{"contrast":null}',
    '{"sepia":101}', '{"exclude":"example.com"}', '{"exclude":[""]}', '{"excludes":["*"]}',
    '{"darkSchemeBackgroundColor":null}', '{"darkSchemeBackgroundColor":"#12345g"}',
  ]) {
    assert.throws(() => parseConfig(source), source);
  }
});
