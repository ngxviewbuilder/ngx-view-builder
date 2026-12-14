/// <reference path="./jexl-parser.d.ts" />
import { states } from 'jexl/dist/parser/states';
import { ternaryStart } from 'jexl/dist/parser/handlers';

/**
 * Jexl 2.3.0 rejects a ternary right after a function call or a transform:
 * `len(x) ? a : b` throws "Token ? unexpected". Every `{field}` is rewritten to
 * `getVal("field")` before evaluation, so `{isVip} ? "a" : "b"` and
 * `{a} > {b} ? ...` hit it as well, and the element silently kept no value.
 *
 * The parser reads its state table from this one shared module, so adding the
 * two missing transitions fixes every Jexl instance at once. Safe to call more
 * than once.
 */
export function allowTernaryAfterCalls(): void {
  for (const state of ['postArgs', 'postTransform']) {
    const tokenTypes = states[state]?.tokenTypes;

    if (tokenTypes && !tokenTypes['question']) {
      tokenTypes['question'] = { toState: 'ternaryMid', handler: ternaryStart };
    }
  }
}
