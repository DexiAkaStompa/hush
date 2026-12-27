import { afterEach, expect, test, vi } from "vitest";
import { createRequire } from "node:module";

const { supportsAcrylic } = createRequire(import.meta.url)("../../electron/window-material.cjs");
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

test("Linea is first and the default, with Liquid Glass second and Hush Void last", async () => {
  vi.stubGlobal("window", { localStorage: { getItem: () => null } });
  const { THEMES, readTheme } = await import("./themes");
  expect(THEMES[0].id).toBe("linea");
  expect(THEMES[1].id).toBe("liquid-glass");
  expect(THEMES.at(-1)?.id).toBe("hush-void");
  expect(readTheme()).toBe("linea");
});
test("Linea loads when theme storage is unavailable", async () => {
  vi.stubGlobal("window", { localStorage: { getItem: () => { throw new Error("blocked"); } } });
  const { readTheme } = await import("./themes");
  expect(readTheme()).toBe("linea");
});
test("saved glass and opaque theme choices remain selected", async () => {
  let saved = "frosted-glass";
  vi.stubGlobal("window", { localStorage: { getItem: () => saved } });
  const { readTheme } = await import("./themes");
  expect(readTheme()).toBe("frosted-glass");
  saved = "liquid-glass"; expect(readTheme()).toBe("liquid-glass");
  saved = "hush-void"; expect(readTheme()).toBe("hush-void");
  saved = "invalid"; expect(readTheme()).toBe("linea");
});

test("all approved designs persist and clear their layout attributes on returning to a classic theme", async () => {
  const h = harness();
  const stored = new Map<string, string>();
  window.localStorage.setItem = (key, value) => { stored.set(key, value); };
  window.localStorage.getItem = key => stored.get(key) ?? null;
  const { THEMES, applyTheme, readTheme } = await import("./themes");
  const dark = ["linea", "abissi", "ardesia", "inchiostro", "basalto", "marea", "notturno", "studio", "orbita"] as const;
  const light = ["prisma", "serra", "quota", "portico"] as const;
  for (const id of [...dark, ...light]) {
    expect(THEMES.filter(theme => theme.id === id)).toHaveLength(1);
    applyTheme(id);
    expect(readTheme()).toBe(id);
    expect(h.dataset.design).toBe(light.some(lightId => lightId === id) ? "light" : "dark");
  }
  applyTheme("frosted-glass");
  expect(h.dataset.design).toBeUndefined();
  stored.set("hush-theme", "carta");
  expect(readTheme()).toBe("linea");
});

function harness(setMaterial?: (enabled: boolean) => Promise<boolean>, reduced = false) {
  const dataset: Record<string, string> = {};
  const listeners: Array<() => void> = [];
  const preference = { matches: reduced, addEventListener: (_: string, listener: () => void) => listeners.push(listener) };
  vi.stubGlobal("document", { documentElement: { dataset } });
  vi.stubGlobal("window", {
    localStorage: { setItem: vi.fn() },
    hushWindow: setMaterial ? { setMaterial } : undefined,
    matchMedia: (query: string) => query.includes("transparency") ? preference : { matches: false, addEventListener: vi.fn() },
  });
  return { dataset, preference, listeners };
}

test("acrylic requires Windows 11 22H2; other compositors use the fallback", () => {
  expect(supportsAcrylic("win32", "10.0.22621")).toBe(true);
  expect(supportsAcrylic("win32", "10.0.26200")).toBe(true);
  expect(supportsAcrylic("win32", "10.0.19045")).toBe(false);
  expect(supportsAcrylic("linux", "6.8.22621")).toBe(false);
});

test("glass remains opaque in browsers without a native material bridge", async () => {
  const h = harness();
  const { applyTheme } = await import("./themes");
  applyTheme("liquid-glass");
  expect(h.dataset.nativeGlass).toBeUndefined();
});

test("native transparency requires acknowledgement and ignores stale theme responses", async () => {
  let resolveGlass!: (value: boolean) => void;
  const material = vi.fn((enabled: boolean) => enabled ? new Promise<boolean>(resolve => { resolveGlass = resolve; }) : Promise.resolve(false));
  const h = harness(material);
  const { applyTheme } = await import("./themes");
  applyTheme("liquid-glass");
  expect(h.dataset.nativeGlass).toBeUndefined();
  applyTheme("hush-void");
  resolveGlass(true);
  await Promise.resolve();
  expect(h.dataset.nativeGlass).toBeUndefined();
  expect(material.mock.calls.map(([enabled]) => enabled)).toEqual([true, false]);
});

test("reduced transparency disables the native material and reacts to preference changes", async () => {
  const material = vi.fn(async (enabled: boolean) => enabled);
  const h = harness(material, true);
  const { applyTheme } = await import("./themes");
  applyTheme("liquid-glass");
  await Promise.resolve();
  expect(material).toHaveBeenLastCalledWith(false);
  h.preference.matches = false;
  h.listeners[0]();
  await Promise.resolve();
  expect(h.dataset.nativeGlass).toBe("true");
  h.preference.matches = true;
  h.listeners[0]();
  expect(h.dataset.nativeGlass).toBeUndefined();
});

test("native API errors preserve the readable fallback", async () => {
  const h = harness(async () => { throw new Error("unsupported compositor"); });
  const { applyTheme } = await import("./themes");
  applyTheme("frosted-glass");
  await Promise.resolve();
  await Promise.resolve();
  expect(h.dataset.nativeGlass).toBeUndefined();
});
