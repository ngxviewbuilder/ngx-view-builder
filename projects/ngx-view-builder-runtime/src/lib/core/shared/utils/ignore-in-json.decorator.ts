const ignoreMetadata = new WeakMap<Function, Set<string>>();

export function IgnoreInJson() {
  return function (target: any, propertyKey: string) {
    const constructor = target.constructor;
    let ignoredKeys = ignoreMetadata.get(constructor);
    if (!ignoredKeys) {
      ignoredKeys = new Set<string>();
      ignoreMetadata.set(constructor, ignoredKeys);
    }
    ignoredKeys.add(propertyKey);
  };
}

export function getIgnoredKeys(obj: any): string[] {
  const allIgnoredKeys = new Set<string>();
  let currentProto = obj.constructor;
  while (currentProto && currentProto !== Object) {
    const ignoredSet = ignoreMetadata.get(currentProto);
    if (ignoredSet) {
      ignoredSet.forEach((key) => allIgnoredKeys.add(key));
    }
    currentProto = Object.getPrototypeOf(currentProto);
  }
  return Array.from(allIgnoredKeys);
}
