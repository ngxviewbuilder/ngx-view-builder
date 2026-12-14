import { ElementBaseModel } from '../models/structure/element-base.model';

/**
 * Whether `element` should inherit its ancestors' disabled/readOnly state at all.
 * `inheritParentState` (if explicitly set) wins; otherwise falls back to the inverse of the
 * legacy `ignoreParentState` flag; defaults to true (inherit) when neither is set.
 */
export function resolveInheritParentState(element: ElementBaseModel | null | undefined): boolean {
  const explicitInherit = element?.['inheritParentState'];
  if (explicitInherit !== undefined && explicitInherit !== null) {
    return Boolean(explicitInherit);
  }
  return !Boolean(element?.['ignoreParentState']);
}

/**
 * `element`'s own disabled/readOnly state (its explicit `disabled`/`readOnly` plus whatever its
 * own disableIf/readonlyIf expression currently evaluates to) - excluding anything inherited
 * from ancestors. Safe to call even before `__pfBase*`/`__pfLogic*` have been initialized.
 */
export function resolveOwnLockState(
  element: ElementBaseModel | null | undefined,
): { disabled: boolean; readOnly: boolean } {
  return {
    disabled: Boolean(element?.['__pfBaseDisabled']) || Boolean(element?.['__pfLogicDisabled']),
    readOnly: Boolean(element?.['__pfBaseReadOnly']) || Boolean(element?.['__pfLogicReadOnly']),
  };
}

/**
 * Walks the `parentElement` chain to compute the disabled/readOnly state `element` should
 * inherit *right now*, independent of whether any ancestor's cascade code has already run this
 * cycle. Every ancestor's OWN lock state (not its already-cascaded one) is consulted directly,
 * so this is correct regardless of nesting depth or event ordering - unlike reading a parent's
 * `.disabled` field, which is only right if that parent's own cascade already executed first.
 */
export function resolveInheritedParentLockState(
  element: ElementBaseModel | null | undefined,
  visited: Set<ElementBaseModel> = new Set(),
): { disabled: boolean; readOnly: boolean } {
  if (!element || visited.has(element) || !resolveInheritParentState(element)) {
    return { disabled: false, readOnly: false };
  }
  visited.add(element);

  const parent = element.parentElement as ElementBaseModel | undefined;
  if (!parent) {
    return { disabled: false, readOnly: false };
  }

  const parentOwn = resolveOwnLockState(parent);
  const parentInherited = resolveInheritedParentLockState(parent, visited);

  return {
    disabled: parentOwn.disabled || parentInherited.disabled,
    readOnly: parentOwn.readOnly || parentInherited.readOnly,
  };
}

/**
 * `element`'s fully-resolved effective disabled/readOnly state: its own lock state OR whatever
 * it inherits from its ancestors. Use this (rather than `resolveInheritedParentLockState`) for
 * dependents that must unconditionally follow a specific ancestor - e.g. a DynamicTable's own
 * cells, which always mirror the table itself and have no independent inheritParentState opt-out.
 */
export function resolveEffectiveLockState(
  element: ElementBaseModel | null | undefined,
): { disabled: boolean; readOnly: boolean } {
  const own = resolveOwnLockState(element);
  const inherited = resolveInheritedParentLockState(element);
  return {
    disabled: own.disabled || inherited.disabled,
    readOnly: own.readOnly || inherited.readOnly,
  };
}
