/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCssLeafRules } from './cssRuleParser';

const SRC_ROOT = path.resolve(__dirname, '../../..');

const CONTROL_BOX_PROPS = new Set([
  'background',
  'background-color',
  'background-image',
  'border',
  'border-color',
  'border-style',
  'border-width',
  'border-top',
  'border-right',
  'border-bottom',
  'border-left',
  'border-radius',
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'padding-inline',
  'padding-block',
  'appearance',
  'box-shadow',
]);

function walkSourceFiles(dir: string, extensions: readonly string[]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') {
        continue;
      }
      out.push(...walkSourceFiles(full, extensions));
    } else if (
      extensions.some((ext) => entry.name.endsWith(ext)) &&
      !/__tests__|\.test\.|\.spec\./.test(entry.name)
    ) {
      out.push(full);
    }
  }
  return out;
}

function walkTsxFiles(dir: string): string[] {
  return walkSourceFiles(dir, ['.tsx']);
}

function collectCssAtImports(cssFilePath: string, visited: Set<string>): void {
  if (!fs.existsSync(cssFilePath)) {
    return;
  }
  const css = fs.readFileSync(cssFilePath, 'utf8');
  const dir = path.dirname(cssFilePath);
  for (const match of css.matchAll(/@import\s+(?:url\(\s*)?['"]([^'"]+\.css)['"]\s*\)?\s*;/g)) {
    const rel = match[1];
    if (!rel || !rel.startsWith('.')) {
      continue;
    }
    const resolved = path.resolve(dir, rel);
    if (!visited.has(resolved) && fs.existsSync(resolved)) {
      visited.add(resolved);
      collectCssAtImports(resolved, visited);
    }
  }
}

function collectImportedCssPaths(): string[] {
  const sourceFiles = walkSourceFiles(SRC_ROOT, ['.ts', '.tsx']);
  const seen = new Set<string>();

  for (const filePath of sourceFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    const dir = path.dirname(filePath);
    for (const match of content.matchAll(
      /\bimport\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+\.css)['"]/g,
    )) {
      const rel = match[1];
      if (!rel) {
        continue;
      }
      const resolved = path.resolve(dir, rel);
      if (fs.existsSync(resolved) && !seen.has(resolved)) {
        seen.add(resolved);
        collectCssAtImports(resolved, seen);
      }
    }
  }

  return Array.from(seen).sort();
}

function splitTopLevel(input: string, delimiter: string): string[] {
  const parts: string[] = [];
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let quote: '"' | "'" | '`' | null = null;
  let start = 0;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '(') {
      parenDepth += 1;
    } else if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
    } else if (ch === '[') {
      bracketDepth += 1;
    } else if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
    } else if (ch === '{') {
      braceDepth += 1;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
    } else if (parenDepth === 0 && bracketDepth === 0 && braceDepth === 0 && ch === delimiter) {
      parts.push(input.slice(start, i));
      start = i + 1;
    }
  }

  parts.push(input.slice(start));
  return parts;
}

function extractSubjectClassCombinations(selectorPart: string): string[][] {
  // Split by top-level combinators outside parentheses and skip state-only rules
  // (:hover, :active, :focus, :focus-visible, .is-selected, etc.) so state styles never mask missing base styles.
  const trimmed = selectorPart.trim();
  if (!trimmed) {
    return [];
  }

  let depth = 0;
  let lastBreak = 0;
  const segments: string[] = [];
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
    } else if (depth === 0 && (ch === ' ' || ch === '>' || ch === '+' || ch === '~')) {
      const seg = trimmed.slice(lastBreak, i).trim();
      if (seg) {
        segments.push(seg);
      }
      lastBreak = i + 1;
    }
  }
  const tail = trimmed.slice(lastBreak).trim();
  if (tail) {
    segments.push(tail);
  }
  const subject = segments[segments.length - 1] ?? '';
  if (!subject) {
    return [];
  }
  if (/:(?:hover|active|focus|focus-visible)\b/i.test(subject)) {
    return [];
  }
  if (
    /\.(?:is-selected|is-active|is-open|is-drag-active|is-disabled|is-placeholder|active)\b/.test(
      subject,
    )
  ) {
    return [];
  }

  // Strip :not(...) so negated classes are not credited as styled
  const withoutNot = subject.replace(/:not\([^)]*\)/g, '');

  const functionalMatch = withoutNot.match(/^:(?:is|where)\(([\s\S]+)\)$/);
  if (functionalMatch) {
    const combos: string[][] = [];
    for (const innerPart of splitTopLevel(functionalMatch[1], ',')) {
      combos.push(...extractSubjectClassCombinations(innerPart));
    }
    return combos;
  }

  const classes: string[] = [];
  for (const m of withoutNot.matchAll(/\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g)) {
    if (m[1]) {
      classes.push(m[1]);
    }
  }
  return classes.length > 0 ? [classes] : [];
}

interface CompoundClassRule {
  readonly requiredClasses: readonly string[];
  readonly boxProps: ReadonlySet<string>;
}

function buildCompoundClassRules(cssFiles: readonly string[]): CompoundClassRule[] {
  const rulesList: CompoundClassRule[] = [];
  for (const file of cssFiles) {
    const css = fs.readFileSync(file, 'utf8');
    const rules = parseCssLeafRules(css);
    for (const rule of rules) {
      const boxProps = new Set<string>();
      for (const decl of rule.declarations.split(';')) {
        const prop = decl.split(':')[0]?.trim().toLowerCase() ?? '';
        if (prop && !prop.startsWith('--') && CONTROL_BOX_PROPS.has(prop)) {
          boxProps.add(prop);
        }
      }
      if (boxProps.size === 0) {
        continue;
      }
      for (const part of splitTopLevel(rule.selector, ',')) {
        for (const requiredClasses of extractSubjectClassCombinations(part)) {
          rulesList.push({ requiredClasses, boxProps });
        }
      }
    }
  }
  return rulesList;
}

function countStyledBoxPropsForBranch(
  branchClasses: readonly string[],
  compoundRules: readonly CompoundClassRule[],
): number {
  const classSet = new Set(branchClasses);
  const matchedProps = new Set<string>();
  for (const rule of compoundRules) {
    if (rule.requiredClasses.every((cls) => classSet.has(cls))) {
      for (const prop of rule.boxProps) {
        matchedProps.add(prop);
      }
    }
  }
  return matchedProps.size;
}

interface ScannedControl {
  readonly file: string;
  readonly tag: string;
  readonly classBranches: readonly (readonly string[])[];
  readonly rawClassAttr: string;
}

function findMatchingTagEnd(source: string, startAfterTagName: number): number {
  let i = startAfterTagName;
  let braceDepth = 0;
  let quote: '"' | "'" | '`' | null = null;
  while (i < source.length) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === '{') {
      braceDepth += 1;
      i += 1;
      continue;
    }
    if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
      i += 1;
      continue;
    }
    if (ch === '>' && braceDepth === 0) {
      return i;
    }
    i += 1;
  }
  return -1;
}

function stripOuterParens(expr: string): string {
  let current = expr.trim();
  while (current.startsWith('(') && current.endsWith(')')) {
    let depth = 0;
    let quote: '"' | "'" | '`' | null = null;
    let wrapsWhole = true;
    for (let i = 0; i < current.length; i += 1) {
      const ch = current[i];
      if (quote) {
        if (ch === '\\') {
          i += 1;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        quote = ch;
      } else if (ch === '(') {
        depth += 1;
      } else if (ch === ')') {
        depth -= 1;
        if (depth === 0 && i < current.length - 1) {
          wrapsWhole = false;
          break;
        }
      }
    }
    if (!wrapsWhole) {
      break;
    }
    current = current.slice(1, -1).trim();
  }
  return current;
}

function findTopLevelTernary(expr: string): {
  readonly thenExpr: string;
  readonly elseExpr: string;
} | null {
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let quote: '"' | "'" | '`' | null = null;
  let questionIdx = -1;
  let nestedTernary = 0;

  for (let i = 0; i < expr.length; i += 1) {
    const ch = expr[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '(') {
      parenDepth += 1;
    } else if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
    } else if (ch === '[') {
      bracketDepth += 1;
    } else if (ch === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
    } else if (ch === '{') {
      braceDepth += 1;
    } else if (ch === '}') {
      braceDepth = Math.max(0, braceDepth - 1);
    } else if (parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      if (ch === '?' && expr[i + 1] !== '.' && expr[i + 1] !== '?') {
        if (questionIdx === -1) {
          questionIdx = i;
        } else {
          nestedTernary += 1;
        }
      } else if (ch === ':' && questionIdx !== -1) {
        if (nestedTernary === 0) {
          return {
            thenExpr: expr.slice(questionIdx + 1, i),
            elseExpr: expr.slice(i + 1),
          };
        }
        nestedTernary -= 1;
      }
    }
  }
  return null;
}

function cartesianJoinStrings(
  left: readonly string[],
  right: readonly string[],
  separator = '',
): string[] {
  const out: string[] = [];
  const cap = 32;
  for (const l of left) {
    for (const r of right) {
      out.push(`${l}${separator}${r}`);
      if (out.length >= cap) {
        return out;
      }
    }
  }
  return out;
}

function expandExprToClassStrings(rawExpr: string): string[] {
  let expr = stripOuterParens(rawExpr);
  expr = expr.replace(/\.trim\(\)\s*$/, '').trim();
  expr = stripOuterParens(expr);

  if (!expr || expr === 'undefined' || expr === 'null' || expr === 'false' || expr === 'true') {
    return [''];
  }

  const ternary = findTopLevelTernary(expr);
  if (ternary) {
    return [
      ...expandExprToClassStrings(ternary.thenExpr),
      ...expandExprToClassStrings(ternary.elseExpr),
    ];
  }

  if (
    (expr.startsWith("'") && expr.endsWith("'")) ||
    (expr.startsWith('"') && expr.endsWith('"'))
  ) {
    return [expr.slice(1, -1)];
  }

  if (expr.startsWith('`') && expr.endsWith('`')) {
    const inner = expr.slice(1, -1);
    let variants: string[] = [''];
    let i = 0;
    let literalStart = 0;
    while (i < inner.length) {
      if (inner[i] === '\\') {
        i += 2;
        continue;
      }
      if (inner[i] === '$' && inner[i + 1] === '{') {
        const prefix = inner.slice(literalStart, i);
        if (prefix) {
          variants = cartesianJoinStrings(variants, [prefix]);
        }
        let depth = 1;
        let j = i + 2;
        let q: '"' | "'" | '`' | null = null;
        while (j < inner.length && depth > 0) {
          const ch = inner[j];
          if (q) {
            if (ch === '\\') {
              j += 2;
              continue;
            }
            if (ch === q) {
              q = null;
            }
          } else if (ch === '"' || ch === "'" || ch === '`') {
            q = ch;
          } else if (ch === '{') {
            depth += 1;
          } else if (ch === '}') {
            depth -= 1;
            if (depth === 0) {
              break;
            }
          }
          j += 1;
        }
        const subExpr = inner.slice(i + 2, j);
        variants = cartesianJoinStrings(variants, expandExprToClassStrings(subExpr));
        i = j + 1;
        literalStart = i;
        continue;
      }
      i += 1;
    }
    const tail = inner.slice(literalStart);
    if (tail) {
      variants = cartesianJoinStrings(variants, [tail]);
    }
    return variants;
  }

  const arrayJoinMatch = expr.match(
    /^\[([\s\S]*)\](?:\s*\.filter\([^)]*\))?\s*\.join\(\s*(['"])\s*\2\s*\)$/,
  );
  if (arrayJoinMatch) {
    const items = splitTopLevel(arrayJoinMatch[1], ',');
    let variants: string[] = [''];
    for (const item of items) {
      variants = cartesianJoinStrings(variants, expandExprToClassStrings(item), ' ');
    }
    return variants;
  }

  // Fallback for dynamic prop/variable identifiers (contributes 0 static classes on its own)
  return [''];
}

function splitClassTokens(classStr: string): string[] {
  return classStr
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => /^[a-zA-Z_-][a-zA-Z0-9_-]*$/.test(part));
}

function extractClassBranchesFromAttrs(attrs: string): {
  readonly classBranches: readonly (readonly string[])[];
  readonly rawClassAttr: string;
} {
  const staticMatch = attrs.match(/\bclassName\s*=\s*(?:"([^"]*)"|'([^']*)')/);
  if (staticMatch) {
    const raw = staticMatch[1] ?? staticMatch[2] ?? '';
    return {
      classBranches: [splitClassTokens(raw)],
      rawClassAttr: raw,
    };
  }

  const exprStart = attrs.search(/\bclassName\s*=\s*\{/);
  if (exprStart === -1) {
    return { classBranches: [[]], rawClassAttr: '' };
  }
  const braceOpen = attrs.indexOf('{', exprStart);
  let depth = 0;
  let i = braceOpen;
  let quote: '"' | "'" | '`' | null = null;
  while (i < attrs.length) {
    const ch = attrs[i];
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        break;
      }
    }
    i += 1;
  }
  const expr = attrs.slice(braceOpen + 1, i);
  const rawStrings = expandExprToClassStrings(expr);
  const branches = rawStrings.map((str) => splitClassTokens(str));
  return {
    classBranches: branches.length > 0 ? branches : [[]],
    rawClassAttr: expr.trim(),
  };
}

function stripTsxComments(source: string): string {
  // Strip /* ... */ block comments and // ... line comments while preserving string/template literals
  let out = '';
  let i = 0;
  let quote: '"' | "'" | '`' | null = null;
  while (i < source.length) {
    const ch = source[i];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < source.length) {
        out += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) {
        break;
      }
      out += ' ';
      i = end + 2;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      const end = source.indexOf('\n', i + 2);
      if (end === -1) {
        break;
      }
      out += '\n';
      i = end + 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function scanInteractiveControls(tsxFiles: readonly string[]): ScannedControl[] {
  const controls: ScannedControl[] = [];
  const startRe = /<(button|input|select|textarea|dialog|div|section|aside|form)\b/g;

  for (const file of tsxFiles) {
    const source = stripTsxComments(fs.readFileSync(file, 'utf8'));
    startRe.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = startRe.exec(source)) !== null) {
      const tag = match[1];
      const tagEnd = findMatchingTagEnd(source, match.index + match[0].length);
      if (tagEnd === -1) {
        continue;
      }
      const attrs = source.slice(match.index + match[0].length, tagEnd);
      const isNativeControl =
        tag === 'button' ||
        tag === 'input' ||
        tag === 'select' ||
        tag === 'textarea' ||
        tag === 'dialog';
      const isDialog = /\brole\s*=\s*["']dialog["']/.test(attrs);
      if (!isNativeControl && !isDialog) {
        continue;
      }
      const typeMatch = attrs.match(/\btype\s*=\s*["']([^"']+)["']/);
      if (
        tag === 'input' &&
        typeMatch &&
        /^(hidden|checkbox|radio|file|range)$/i.test(typeMatch[1])
      ) {
        continue;
      }
      if (/\baria-hidden\s*=\s*["']true["']/.test(attrs)) {
        continue;
      }

      const { classBranches, rawClassAttr } = extractClassBranchesFromAttrs(attrs);
      controls.push({
        file: path.relative(SRC_ROOT, file).replace(/\\/g, '/'),
        tag: isDialog && !isNativeControl ? 'role="dialog"' : tag,
        classBranches,
        rawClassAttr,
      });
    }
  }

  return controls;
}

describe('Native control styling contract (F9 guard)', () => {
  it('ensures every routed button, input, select, textarea, and dialog carries explicit styled CSS classes across every dynamic class branch', () => {
    const cssPaths = collectImportedCssPaths();
    expect(cssPaths.length).toBeGreaterThanOrEqual(15);

    const compoundRules = buildCompoundClassRules(cssPaths);
    const tsxFiles = walkTsxFiles(SRC_ROOT);
    const controls = scanInteractiveControls(tsxFiles);
    expect(controls.length).toBeGreaterThan(100);

    // Explicit coverage across all 5 tracked control categories in the live codebase
    expect(controls.some((c) => c.tag === 'button')).toBe(true);
    expect(controls.some((c) => c.tag === 'input')).toBe(true);
    expect(controls.some((c) => c.tag === 'select')).toBe(true);
    expect(controls.some((c) => c.tag === 'textarea')).toBe(true);
    expect(controls.some((c) => c.tag === 'role="dialog"' || c.tag === 'dialog')).toBe(true);

    const unstyledControls: string[] = [];

    for (const control of controls) {
      for (const branchClasses of control.classBranches) {
        const styledPropCount = countStyledBoxPropsForBranch(branchClasses, compoundRules);
        if (styledPropCount < 2) {
          unstyledControls.push(
            `${control.file} <${control.tag}> branch=[${branchClasses.join(' ') || '(empty)'}] className="${control.rawClassAttr || '(missing)'}"`,
          );
        }
      }
    }

    expect(unstyledControls).toEqual([]);
  });

  it('catches unstyled ternary branches, native <dialog> without box styles, <select>/<textarea> gaps, and compound selector mismatches', () => {
    const cssPaths = collectImportedCssPaths();
    const compoundRules = buildCompoundClassRules(cssPaths);

    // Per-branch ternary evaluation: base+branchA styled, branchB unstyled -> caught!
    const ternaryWithBrokenBranch = extractClassBranchesFromAttrs(
      `className={isPrimary ? 'rj-btn rj-btn-primary' : 'unstyled-fallback'}`,
    );
    expect(ternaryWithBrokenBranch.classBranches).toEqual([
      ['rj-btn', 'rj-btn-primary'],
      ['unstyled-fallback'],
    ]);
    expect(
      countStyledBoxPropsForBranch(ternaryWithBrokenBranch.classBranches[0], compoundRules),
    ).toBeGreaterThanOrEqual(2);
    expect(
      countStyledBoxPropsForBranch(ternaryWithBrokenBranch.classBranches[1], compoundRules),
    ).toBeLessThan(2);

    // Valid button pairing rj-btn with a hook/state modifier class passes on every branch
    const validTernary = extractClassBranchesFromAttrs(
      `className={\`rj-btn \${isSelected ? 'is-selected' : ''}\`}`,
    );
    expect(validTernary.classBranches).toEqual([['rj-btn', 'is-selected'], ['rj-btn']]);
    for (const branch of validTernary.classBranches) {
      expect(countStyledBoxPropsForBranch(branch, compoundRules)).toBeGreaterThanOrEqual(2);
    }

    // Compound selector resolution: `.foo.bar` requires both `foo` and `bar`
    const syntheticCompoundRules: CompoundClassRule[] = [
      { requiredClasses: ['foo', 'bar'], boxProps: new Set(['background', 'border', 'padding']) },
    ];
    expect(countStyledBoxPropsForBranch(['bar'], syntheticCompoundRules)).toBe(0);
    expect(countStyledBoxPropsForBranch(['foo', 'bar'], syntheticCompoundRules)).toBe(3);

    // Explicit tag checks for <select>, <textarea>, <button>, and <dialog>
    expect(countStyledBoxPropsForBranch(['rj-select'], compoundRules)).toBeGreaterThanOrEqual(2);
    expect(
      countStyledBoxPropsForBranch(['rj-input', 'rec-textarea'], compoundRules),
    ).toBeGreaterThanOrEqual(2);
    expect(countStyledBoxPropsForBranch(['rj-dialog'], compoundRules)).toBeGreaterThanOrEqual(2);
    expect(countStyledBoxPropsForBranch([''], compoundRules)).toBe(0);
  });
});
