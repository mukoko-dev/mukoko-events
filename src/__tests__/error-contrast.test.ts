import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Error text uses the `--error` token (`text-error`), often over a 10% error
 * tint (`bg-error/10`). Both must clear WCAG AAA (7:1) on every surface it
 * sits on, in the light and dark themes.
 */
const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");

function block(selector: string): string {
  const start = css.indexOf(`\n${selector} {`);
  expect(start).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("\n}", start));
}

function token(scope: string, name: string): string {
  const match = scope.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  expect(match, `--${name}`).not.toBeNull();
  return match![1];
}

const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance([r, g, b]: number[]): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: number[], b: number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const tint = (fg: number[], bg: number[], alpha: number) =>
  fg.map((c, i) => alpha * c + (1 - alpha) * bg[i]);

describe.each([".dark", ".light"])("%s --error", (selector) => {
  const scope = block(selector);
  const error = rgb(token(scope, "error"));
  const surfaces = ["base", "surface", "container"].map((n) =>
    rgb(token(scope, n)),
  );

  it("is AAA (7:1) on every page surface", () => {
    for (const bg of surfaces) {
      expect(contrast(error, bg)).toBeGreaterThanOrEqual(7);
    }
  });

  it("stays AAA over a 10% error tint", () => {
    for (const bg of surfaces) {
      expect(contrast(error, tint(error, bg, 0.1))).toBeGreaterThanOrEqual(7);
    }
  });
});
