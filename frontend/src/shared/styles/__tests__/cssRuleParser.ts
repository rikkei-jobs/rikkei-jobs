/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';

export interface CssLeafRule {
  readonly selector: string;
  readonly declarations: string;
  readonly atContext: readonly string[];
}

export const DESKTOP_SCALE_MEDIA_QUERY = '@media (min-width: 1024px) and (pointer: fine)';

export function readFrontendSrcFile(relativePath: string): string {
  const srcRoot = path.resolve(__dirname, '../../..');
  return fs.readFileSync(path.join(srcRoot, relativePath), 'utf8');
}

export function normalizeCssWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function parseCssLeafRules(css: string): CssLeafRule[] {
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: CssLeafRule[] = [];

  function walk(input: string, atContext: readonly string[]): void {
    let i = 0;
    while (i < input.length) {
      while (i < input.length && /\s/.test(input[i])) {
        i += 1;
      }
      if (i >= input.length) {
        break;
      }
      const openIdx = input.indexOf('{', i);
      if (openIdx === -1) {
        break;
      }
      const header = normalizeCssWhitespace(input.slice(i, openIdx));
      let depth = 1;
      let j = openIdx + 1;
      while (j < input.length && depth > 0) {
        if (input[j] === '{') {
          depth += 1;
        } else if (input[j] === '}') {
          depth -= 1;
        }
        j += 1;
      }
      const body = input.slice(openIdx + 1, j - 1);
      if (header.startsWith('@')) {
        if (/^@(media|container|supports|layer)\b/i.test(header)) {
          walk(body, [...atContext, header]);
        }
      } else if (header.length > 0) {
        rules.push({ selector: header, declarations: body, atContext });
      }
      i = j;
    }
  }

  walk(cleaned, []);
  return rules;
}

export function isInDesktopScaleQuery(rule: CssLeafRule): boolean {
  return rule.atContext.some((ctx) => normalizeCssWhitespace(ctx) === DESKTOP_SCALE_MEDIA_QUERY);
}

export function selectorParts(selector: string): string[] {
  return selector.split(',').map((part) => normalizeCssWhitespace(part));
}
