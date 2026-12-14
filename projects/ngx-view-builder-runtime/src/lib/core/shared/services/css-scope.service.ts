import { Injectable, inject } from '@angular/core';
import { MarkupSecurityService } from './markup-security.service';

/**
 * Rewrites author CSS so every rule only reaches one element's subtree.
 *
 * Both the customHtml element and the rich text viewer take the same markup -
 * a `<style>` block plus content - and must paint it the same way, so they share
 * this scoper instead of each guessing at one. Flattening nested rules, keeping
 * `@media` intact and mapping `:root`/`html`/`body` onto the host is what makes
 * markup authored in one element survive being shown in the other.
 */
@Injectable({
  providedIn: 'root',
})
export class CssScopeService {
  private readonly nestedStyleAtRules = [
    '@container',
    '@document',
    '@layer',
    '@media',
    '@scope',
    '@starting-style',
    '@supports',
  ];

  private markupSecurityService = inject(MarkupSecurityService);

  scopeCssText(cssText: string, hostSelector: string): string {
    const normalizedCssText = this.markupSecurityService
      .sanitizeCssText(String(cssText ?? ''))
      .trim();
    const normalizedHostSelector = String(hostSelector ?? '').trim();
    if (!normalizedCssText || !normalizedHostSelector) {
      return normalizedCssText;
    }
    const flattenedCssText = this.flattenNestedCss(normalizedCssText);
    return this.scopeCssBlock(flattenedCssText, normalizedHostSelector);
  }

  private scopeCssBlock(cssText: string, hostSelector: string): string {
    const source = String(cssText ?? '');
    let cursor = 0;
    let output = '';
    while (cursor < source.length) {
      const openBraceIndex = this.findNextCssBlockOpen(source, cursor);
      if (openBraceIndex < 0) {
        output += source.slice(cursor);
        break;
      }
      const blockHeader = source.slice(cursor, openBraceIndex).trim();
      const closeBraceIndex = this.findMatchingCssBrace(source, openBraceIndex);
      if (closeBraceIndex < 0) {
        output += source.slice(cursor);
        break;
      }
      const blockBody = source.slice(openBraceIndex + 1, closeBraceIndex);
      if (!blockHeader) {
        cursor = closeBraceIndex + 1;
        continue;
      }
      if (blockHeader.startsWith('@')) {
        const normalizedAtRule = blockHeader.toLowerCase();
        if (this.nestedStyleAtRules.some((rule) => normalizedAtRule.startsWith(rule))) {
          output += `${blockHeader}{${this.scopeCssBlock(blockBody, hostSelector)}}`;
        } else {
          output += `${blockHeader}{${blockBody}}`;
        }
        cursor = closeBraceIndex + 1;
        continue;
      }
      const scopedSelectors = this.splitCssSelectors(blockHeader)
        .map((selector) => this.prefixCssSelector(selector, hostSelector))
        .join(', ');
      output += `${scopedSelectors}{${blockBody}}`;
      const declarationOnlyBody = this.extractDeclarationOnlyBody(blockBody);
      if (declarationOnlyBody && declarationOnlyBody.trim() !== blockBody.trim()) {
        output += `${scopedSelectors}{${declarationOnlyBody}}`;
      }
      cursor = closeBraceIndex + 1;
    }
    return output.trim();
  }

  private flattenNestedCss(cssText: string): string {
    return this.flattenNestedCssBlock(String(cssText ?? '')).trim();
  }

  private flattenNestedCssBlock(cssText: string): string {
    const source = String(cssText ?? '');
    let cursor = 0;
    const outputParts: string[] = [];
    while (cursor < source.length) {
      const openBraceIndex = this.findNextCssBlockOpen(source, cursor);
      if (openBraceIndex < 0) {
        const tail = source.slice(cursor).trim();
        if (tail) {
          outputParts.push(tail);
        }
        break;
      }
      const blockHeader = source.slice(cursor, openBraceIndex).trim();
      const closeBraceIndex = this.findMatchingCssBrace(source, openBraceIndex);
      if (closeBraceIndex < 0) {
        const tail = source.slice(cursor).trim();
        if (tail) {
          outputParts.push(tail);
        }
        break;
      }
      const blockBody = source.slice(openBraceIndex + 1, closeBraceIndex);
      if (!blockHeader) {
        cursor = closeBraceIndex + 1;
        continue;
      }
      if (blockHeader.startsWith('@')) {
        const normalizedAtRule = blockHeader.toLowerCase();
        if (this.nestedStyleAtRules.some((rule) => normalizedAtRule.startsWith(rule))) {
          outputParts.push(`${blockHeader}{${this.flattenNestedCssBlock(blockBody)}}`);
        } else {
          outputParts.push(`${blockHeader}{${blockBody}}`);
        }
        cursor = closeBraceIndex + 1;
        continue;
      }
      const selectors = this.splitCssSelectors(blockHeader);
      if (selectors.length > 0) {
        const flattenedRule = this.flattenNestedRule(selectors, blockBody);
        if (flattenedRule) {
          outputParts.push(flattenedRule);
        }
      }
      cursor = closeBraceIndex + 1;
    }
    return outputParts.join('\n').trim();
  }

  private flattenNestedRule(parentSelectors: string[], ruleBody: string): string {
    const normalizedParents = parentSelectors
      .map((selector) => String(selector ?? '').trim())
      .filter((selector) => selector.length > 0);
    if (normalizedParents.length === 0) {
      return '';
    }
    const parsed = this.parseNestedRuleBody(ruleBody);
    const parts: string[] = [];
    const declarations = parsed.declarations.trim();
    if (declarations) {
      parts.push(`${normalizedParents.join(', ')}{${declarations}}`);
    }
    parsed.nestedBlocks.forEach((block) => {
      const nestedHeader = String(block.header ?? '').trim();
      if (!nestedHeader) {
        return;
      }
      if (nestedHeader.startsWith('@')) {
        const normalizedAtRule = nestedHeader.toLowerCase();
        if (this.nestedStyleAtRules.some((rule) => normalizedAtRule.startsWith(rule))) {
          const nestedContent = this.flattenNestedRule(normalizedParents, block.body);
          if (nestedContent.trim()) {
            parts.push(`${nestedHeader}{${nestedContent}}`);
          }
        } else {
          parts.push(`${nestedHeader}{${block.body}}`);
        }
        return;
      }
      const nestedSelectors = this.combineNestedSelectors(
        normalizedParents,
        this.splitCssSelectors(nestedHeader),
      );
      if (nestedSelectors.length === 0) {
        return;
      }
      const nestedRule = this.flattenNestedRule(nestedSelectors, block.body);
      if (nestedRule.trim()) {
        parts.push(nestedRule);
      }
    });
    return parts.join('\n').trim();
  }

  private parseNestedRuleBody(ruleBody: string): {
    declarations: string;
    nestedBlocks: Array<{ header: string; body: string }>;
  } {
    const source = String(ruleBody ?? '');
    let cursor = 0;
    let declarations = '';
    const nestedBlocks: Array<{ header: string; body: string }> = [];
    while (cursor < source.length) {
      const openBraceIndex = this.findNextCssBlockOpen(source, cursor);
      if (openBraceIndex < 0) {
        declarations += source.slice(cursor);
        break;
      }
      const closeBraceIndex = this.findMatchingCssBrace(source, openBraceIndex);
      if (closeBraceIndex < 0) {
        declarations += source.slice(cursor);
        break;
      }
      const segment = source.slice(cursor, openBraceIndex);
      const separatorIndex = segment.lastIndexOf(';');
      let nestedHeader = '';
      if (separatorIndex >= 0) {
        declarations += segment.slice(0, separatorIndex + 1);
        nestedHeader = segment.slice(separatorIndex + 1).trim();
      } else {
        nestedHeader = segment.trim();
      }
      if (nestedHeader) {
        nestedBlocks.push({
          header: nestedHeader,
          body: source.slice(openBraceIndex + 1, closeBraceIndex),
        });
      } else {
        declarations += segment;
      }
      cursor = closeBraceIndex + 1;
    }
    return {
      declarations: declarations.trim(),
      nestedBlocks,
    };
  }

  private combineNestedSelectors(parentSelectors: string[], nestedSelectors: string[]): string[] {
    const combined: string[] = [];
    parentSelectors.forEach((parentSelector) => {
      const normalizedParent = String(parentSelector ?? '').trim();
      if (!normalizedParent) {
        return;
      }
      nestedSelectors.forEach((nestedSelector) => {
        const normalizedNested = String(nestedSelector ?? '').trim();
        if (!normalizedNested) {
          return;
        }
        if (normalizedNested.includes('&')) {
          combined.push(normalizedNested.replaceAll('&', normalizedParent).trim());
          return;
        }
        if (normalizedNested.startsWith(':')) {
          combined.push(`${normalizedParent}${normalizedNested}`);
          return;
        }
        if (
          normalizedNested.startsWith('>') ||
          normalizedNested.startsWith('+') ||
          normalizedNested.startsWith('~')
        ) {
          combined.push(`${normalizedParent} ${normalizedNested}`);
          return;
        }
        combined.push(`${normalizedParent} ${normalizedNested}`);
      });
    });
    return combined.filter((selector) => selector.length > 0);
  }

  private findNextCssBlockOpen(source: string, startIndex: number): number {
    let quote: "'" | '"' | null = null;
    let isComment = false;
    for (let index = startIndex; index < source.length; index += 1) {
      const char = source[index];
      const nextChar = source[index + 1];
      if (isComment) {
        if (char === '*' && nextChar === '/') {
          isComment = false;
          index += 1;
        }
        continue;
      }
      if (!quote && char === '/' && nextChar === '*') {
        isComment = true;
        index += 1;
        continue;
      }
      if (quote) {
        if (char === '\\') {
          index += 1;
          continue;
        }
        if (char === quote) {
          quote = null;
        }
        continue;
      }
      if (char === "'" || char === '"') {
        quote = char as "'" | '"';
        continue;
      }
      if (char === '{') {
        return index;
      }
    }
    return -1;
  }

  private findMatchingCssBrace(source: string, openBraceIndex: number): number {
    let depth = 0;
    let quote: "'" | '"' | null = null;
    let isComment = false;
    for (let index = openBraceIndex; index < source.length; index += 1) {
      const char = source[index];
      const nextChar = source[index + 1];
      if (isComment) {
        if (char === '*' && nextChar === '/') {
          isComment = false;
          index += 1;
        }
        continue;
      }
      if (!quote && char === '/' && nextChar === '*') {
        isComment = true;
        index += 1;
        continue;
      }
      if (quote) {
        if (char === '\\') {
          index += 1;
          continue;
        }
        if (char === quote) {
          quote = null;
        }
        continue;
      }
      if (char === "'" || char === '"') {
        quote = char as "'" | '"';
        continue;
      }
      if (char === '{') {
        depth += 1;
        continue;
      }
      if (char === '}') {
        depth -= 1;
        if (depth === 0) {
          return index;
        }
      }
    }
    return -1;
  }

  private prefixCssSelector(selector: string, hostSelector: string): string {
    const normalizedSelector = String(selector ?? '').trim();
    if (!normalizedSelector) {
      return hostSelector;
    }
    if (normalizedSelector.includes(hostSelector)) {
      return normalizedSelector;
    }
    if (
      normalizedSelector === ':root' ||
      normalizedSelector === 'html' ||
      normalizedSelector === 'body'
    ) {
      return hostSelector;
    }
    if (normalizedSelector.startsWith(':host')) {
      return normalizedSelector.replace(/:host\b/g, hostSelector);
    }
    return `${hostSelector} ${normalizedSelector}`;
  }

  private splitCssSelectors(selectorGroup: string): string[] {
    const source = String(selectorGroup ?? '');
    const selectors: string[] = [];
    let current = '';
    let quote: "'" | '"' | null = null;
    let parenthesisDepth = 0;
    let bracketDepth = 0;
    for (let index = 0; index < source.length; index += 1) {
      const char = source[index];
      if (quote) {
        current += char;
        if (char === '\\') {
          const escaped = source[index + 1];
          if (escaped !== undefined) {
            current += escaped;
            index += 1;
          }
          continue;
        }
        if (char === quote) {
          quote = null;
        }
        continue;
      }
      if (char === "'" || char === '"') {
        quote = char as "'" | '"';
        current += char;
        continue;
      }
      if (char === '(') {
        parenthesisDepth += 1;
        current += char;
        continue;
      }
      if (char === ')' && parenthesisDepth > 0) {
        parenthesisDepth -= 1;
        current += char;
        continue;
      }
      if (char === '[') {
        bracketDepth += 1;
        current += char;
        continue;
      }
      if (char === ']' && bracketDepth > 0) {
        bracketDepth -= 1;
        current += char;
        continue;
      }
      if (char === ',' && parenthesisDepth === 0 && bracketDepth === 0) {
        const normalized = current.trim();
        if (normalized) {
          selectors.push(normalized);
        }
        current = '';
        continue;
      }
      current += char;
    }
    const tail = current.trim();
    if (tail) {
      selectors.push(tail);
    }
    return selectors;
  }

  private extractDeclarationOnlyBody(body: string): string {
    const source = String(body ?? '');
    if (!source.includes('{')) {
      return source.trim();
    }
    let output = '';
    let depth = 0;
    let quote: "'" | '"' | null = null;
    let isComment = false;
    for (let index = 0; index < source.length; index += 1) {
      const char = source[index];
      const nextChar = source[index + 1];
      if (isComment) {
        if (char === '*' && nextChar === '/') {
          isComment = false;
          index += 1;
        }
        if (depth === 0) {
          output += char;
        }
        continue;
      }
      if (!quote && char === '/' && nextChar === '*') {
        isComment = true;
        if (depth === 0) {
          output += char;
        }
        continue;
      }
      if (quote) {
        if (depth === 0) {
          output += char;
        }
        if (char === '\\') {
          const escaped = source[index + 1];
          if (escaped !== undefined) {
            if (depth === 0) {
              output += escaped;
            }
            index += 1;
          }
          continue;
        }
        if (char === quote) {
          quote = null;
        }
        continue;
      }
      if (char === "'" || char === '"') {
        quote = char as "'" | '"';
        if (depth === 0) {
          output += char;
        }
        continue;
      }
      if (char === '{') {
        if (depth === 0) {
          const lastSemicolonIndex = output.lastIndexOf(';');
          output = lastSemicolonIndex >= 0 ? output.slice(0, lastSemicolonIndex + 1) : '';
        }
        depth += 1;
        continue;
      }
      if (char === '}') {
        if (depth > 0) {
          depth -= 1;
          continue;
        }
      }
      if (depth === 0) {
        output += char;
      }
    }
    return output.trim();
  }
}
