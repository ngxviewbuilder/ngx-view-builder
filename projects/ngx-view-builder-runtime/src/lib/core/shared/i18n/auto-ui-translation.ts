type Dictionary = Record<string, string>;

const EN_PROPERTY_OVERRIDES: Dictionary = {
  inputMask: 'Input mask',
  rows: 'Rows',
  pickerMode: 'Picker mode',
  outputFormat: 'Output format',
  minValue: 'Min value',
  maxValue: 'Max value',
  visualFormatEnabled: 'Use visual number format',
  valueStorageType: 'Store value as',
};

const EN_CHOICE_OVERRIDES: Dictionary = {
  'status.default': 'Default',
  'status.readonly': 'Read only',
};

const EN_PROPERTY_CATEGORY_MAP: Dictionary = {
  general: 'General',
  restrictions: 'Restrictions',
  validators: 'Validators',
  logic: 'Logic',
  dataSet: 'Data',
  columns: 'Columns',
  options: 'Options',
  events: 'Events',
  design: 'Design',
  texts: 'Texts',
};

function splitTokens(value: string): string[] {
  return String(value ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-]+/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0);
}

function toSentenceCase(value: string): string {
  const normalized = String(value ?? '').trim();
  if (!normalized) {
    return normalized;
  }
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

function humanizeEnglish(value: string): string {
  const tokens = splitTokens(value);
  if (tokens.length === 0) {
    return value;
  }
  return toSentenceCase(
    tokens
      .map((token) => {
        const lower = token.toLowerCase();
        if (lower === 'id') return 'ID';
        if (lower === 'html') return 'HTML';
        if (lower === 'json') return 'JSON';
        if (lower === 'url') return 'URL';
        if (lower === 'ui') return 'UI';
        return lower;
      })
      .join(' '),
  );
}

function translateProperty(propertyKey: string): string {
  if (EN_PROPERTY_OVERRIDES[propertyKey]) {
    return EN_PROPERTY_OVERRIDES[propertyKey];
  }
  if (propertyKey.endsWith('If') && propertyKey.length > 2) {
    const base = propertyKey.slice(0, -2);
    return `${translateProperty(base)} if`;
  }
  return humanizeEnglish(propertyKey);
}

function translatePropertyChoice(propertyKey: string, value: string): string {
  const overrideKey = `${propertyKey}.${value}`;
  if (EN_CHOICE_OVERRIDES[overrideKey]) {
    return EN_CHOICE_OVERRIDES[overrideKey];
  }
  return humanizeEnglish(value);
}

function translatePropertyCategory(category: string): string | null {
  return EN_PROPERTY_CATEGORY_MAP[category] ?? null;
}

export function autoTranslateUiKey(key: string, language: string): string | null {
  const normalizedKey = String(key ?? '').trim();
  const normalizedLanguage = String(language ?? '')
    .trim()
    .toLowerCase();

  if (!normalizedKey) {
    return null;
  }

  if (normalizedKey.startsWith('property.')) {
    return translateProperty(normalizedKey.slice('property.'.length));
  }

  if (normalizedKey.startsWith('propertyChoice.')) {
    const body = normalizedKey.slice('propertyChoice.'.length);
    const firstDot = body.indexOf('.');
    if (firstDot === -1) {
      return null;
    }
    const propertyKey = body.slice(0, firstDot);
    const value = body.slice(firstDot + 1);
    if (!propertyKey || !value) {
      return null;
    }
    return translatePropertyChoice(propertyKey, value);
  }

  if (normalizedKey.startsWith('propertyCategory.')) {
    return translatePropertyCategory(normalizedKey.slice('propertyCategory.'.length));
  }

  return null;
}
