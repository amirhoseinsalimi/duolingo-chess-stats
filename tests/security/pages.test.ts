// @vitest-environment jsdom
import axe from 'axe-core';
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const dist = 'apps/extension/dist/';
it.each(['app', 'popup'])(
  'ships an accessible %s page with local external scripts',
  async (name) => {
    const path = dist + name + '.html';
    expect(existsSync(path), path).toBe(true);
    const page = new DOMParser().parseFromString(readFileSync(path, 'utf8'), 'text/html');
    const scripts = [...page.scripts];
    expect(scripts.map((s) => s.getAttribute('src'))).toEqual([
      './theme-init.js',
      './' + name + '.js',
    ]);
    for (const script of scripts) {
      expect(script.textContent).toBe('');
      expect(existsSync(dist + script.getAttribute('src'))).toBe(true);
    }
    document.replaceChild(
      document.importNode(page.documentElement, true),
      document.documentElement,
    );
    const results = await axe.run(document, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  },
);
