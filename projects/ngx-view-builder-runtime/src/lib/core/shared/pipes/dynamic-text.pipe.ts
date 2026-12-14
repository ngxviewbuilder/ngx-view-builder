import { Pipe, PipeTransform, inject } from '@angular/core';
import { get } from 'lodash-es';
import { DataService } from '../services/data.service';
import { ExpressionService } from '../services/expression.service';
import { ElementBaseModel } from '../models/structure/element-base.model';
import { resolveRuntimeTextContextValue } from '../utils/runtime-numbering-context';
import { resolveElementRowScopedPath } from '../utils/row-scope';

@Pipe({
  name: 'dynamicText',
  standalone: true,
  pure: false,
})
export class DynamicTextPipe implements PipeTransform {
  private dataService = inject(DataService);

  private expressionService = inject(ExpressionService);

  transform(value: unknown, contextElement?: Record<string, unknown> | null): string {
    if (value === null || value === undefined) {
      return '';
    }
    const sourceText = String(value);
    if (!sourceText.includes('{')) {
      return sourceText;
    }
    // `{name}` is the documented form for labels and other text properties, and
    // `{{name}}` the one for templates. Both are read here, since the double form
    // used to leave a stray brace on screen and authors reach for it out of habit.
    return sourceText.replace(/\{\{\s*([^{}]+?)\s*\}\}|\{([^{}]+)\}/g, (_: string, doubleToken: string, singleToken: string) => {
      // `panel.index` and `row.index` read the same as `{index}`, as they do in
      // expressions; resolved as a path they looked for a field named `index`.
      const token = String(doubleToken ?? singleToken ?? '')
        .trim()
        .replace(/^(?:panel|row)\.index$/, 'index');
      const rawContextValue = resolveRuntimeTextContextValue(contextElement, token);
      if (rawContextValue !== undefined) {
        return this.stringifyValue(rawContextValue);
      }
      const resolvedPath = this.resolvePath(token, contextElement);
      if (!resolvedPath) {
        return '';
      }
      const resolvedValue = this.resolveTokenValue(resolvedPath, contextElement);
      return this.stringifyValue(resolvedValue);
    });
  }

  private resolvePath(token: string, contextElement?: Record<string, unknown> | null): string {
    const normalized = String(token ?? '').trim();
    if (!normalized) {
      return '';
    }
    if (!contextElement || !this.isElementContext(contextElement)) {
      return normalized;
    }
    // Inside a data row (dynamicTable/dynamicPanel row or a table cell) a token
    // is resolved against that row first: `row.x`/`panel.x`, and a bare sibling
    // field name such as `{column2}`, both point at the current row.
    const rowScopedPath = resolveElementRowScopedPath(contextElement as ElementBaseModel, normalized, (dataPath) =>
      this.dataService.getValue(dataPath),
    );
    if (rowScopedPath && rowScopedPath !== normalized) {
      return rowScopedPath;
    }
    if (normalized.includes('row.') || normalized.includes('panel.')) {
      return this.expressionService.replacePlaceholder(contextElement, normalized);
    }
    return normalized;
  }

  private resolveTokenValue(
    token: string,
    contextElement?: Record<string, unknown> | null,
  ): unknown {
    const contextValue = resolveRuntimeTextContextValue(contextElement, token);
    if (contextValue !== undefined) {
      return contextValue;
    }
    const directValue = this.dataService.getValue(token);
    if (directValue !== undefined) {
      return directValue;
    }
    const runtimeVariableValue = this.resolveRuntimeVariableValue(token);
    if (runtimeVariableValue !== undefined) {
      return runtimeVariableValue;
    }
    if (!this.isElementContext(contextElement)) {
      return directValue;
    }
    try {
      const expression = this.expressionService.applyContextToExpression(token, contextElement);
      return this.expressionService.runPropertyConditionSync(
        this.buildEvaluationContext(),
        expression,
      );
    } catch {
      return directValue;
    }
  }

  private isElementContext(
    contextElement: Record<string, unknown> | null | undefined,
  ): contextElement is ElementBaseModel {
    if (!contextElement) {
      return false;
    }
    if (typeof contextElement['name'] === 'string') {
      return true;
    }
    if (typeof contextElement['dataPath'] === 'string') {
      return true;
    }
    return !!contextElement['parentElement'];
  }

  private resolveRuntimeVariableValue(token: string): unknown {
    const normalizedToken = String(token ?? '').trim();
    if (!normalizedToken || normalizedToken.startsWith('__')) {
      return undefined;
    }
    return this.dataService.getValue(`__variables.${normalizedToken}`);
  }

  private buildEvaluationContext(): Record<string, unknown> {
    const dataSnapshot = this.dataService.getData();
    const context = this.dataService.buildRuntimeContext(undefined, dataSnapshot);
    const runtimeVariables = get(context, '__variables');
    if (
      !runtimeVariables ||
      typeof runtimeVariables !== 'object' ||
      Array.isArray(runtimeVariables)
    ) {
      return context;
    }
    Object.entries(runtimeVariables as Record<string, unknown>).forEach(([key, value]) => {
      const normalizedKey = String(key ?? '').trim();
      if (
        !normalizedKey ||
        normalizedKey === 'route' ||
        normalizedKey === 'external' ||
        Object.prototype.hasOwnProperty.call(context, normalizedKey)
      ) {
        return;
      }
      context[normalizedKey] = value;
    });
    return context;
  }

  private stringifyValue(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (Array.isArray(value)) {
      const primitiveValues = value.filter(
        (item) =>
          item === null ||
          item === undefined ||
          typeof item === 'string' ||
          typeof item === 'number' ||
          typeof item === 'boolean',
      );
      if (primitiveValues.length === value.length) {
        return primitiveValues.map((item) => String(item ?? '')).join(', ');
      }
      try {
        return JSON.stringify(value);
      } catch {
        return '';
      }
    }
    if (typeof value === 'object') {
      try {
        return JSON.stringify(value);
      } catch {
        return '';
      }
    }
    return String(value);
  }
}
