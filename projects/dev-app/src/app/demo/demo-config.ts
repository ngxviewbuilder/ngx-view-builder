import { IStructure } from '@ngxviewbuilder/runtime';

const PAGE_STORAGE_KEY = 'ngx-view-builder.test-app.page-json.v1';
const DATA_STORAGE_KEY = 'ngx-view-builder.test-app.data-json.v1';

// Initial demo view — a first impression matters more than a blank canvas: it shows
// layout, choices, dates, logic (visibleIf), and validation. Reset restores exactly this.
const DEFAULT_DEMO_STRUCTURE: IStructure = {
  settings: { width: '900', language: 'en', renderMode: 'page' },
  pages: [
    {
      name: 'pageOnboarding',
      rows: [
        { columns: [{ elementRef: 'fullName' }, { elementRef: 'email' }] },
        { columns: [{ elementRef: 'startDate' }, { elementRef: 'role' }] },
        { columns: [{ elementRef: 'experience' }] },
        { columns: [{ elementRef: 'portfolioUrl' }] },
        { columns: [{ elementRef: 'bio' }] },
        { columns: [{ elementRef: 'newsletter' }] },
      ],
    },
  ],
  elements: {
    pageOnboarding: {
      name: 'pageOnboarding',
      label: 'Team member onboarding',
      type: 'page',
    },
    fullName: {
      name: 'fullName',
      label: 'Full name',
      type: 'text',
      required: true,
      placeholder: 'Jane Doe',
    },
    email: {
      name: 'email',
      label: 'Work email',
      type: 'text',
      required: true,
      placeholder: 'jane@company.com',
    },
    startDate: {
      name: 'startDate',
      label: 'Start date',
      type: 'datepicker',
    },
    role: {
      name: 'role',
      label: 'Role',
      type: 'select',
      options: [
        { value: 'engineer', label: 'Engineer' },
        { value: 'designer', label: 'Designer' },
        { value: 'analyst', label: 'Analyst' },
        { value: 'manager', label: 'Manager' },
      ],
    },
    experience: {
      name: 'experience',
      label: 'Experience level',
      type: 'radio',
      options: [
        { value: 'junior', label: 'Junior' },
        { value: 'mid', label: 'Mid' },
        { value: 'senior', label: 'Senior' },
      ],
    },
    portfolioUrl: {
      name: 'portfolioUrl',
      label: 'Portfolio / GitHub URL',
      type: 'text',
      placeholder: 'https://…',
      visibleIf: "!({experience} == 'junior')",
      logicExecutionMode: 'onChange',
    },
    bio: {
      name: 'bio',
      label: 'Short bio',
      type: 'textarea',
    },
    newsletter: {
      name: 'newsletter',
      label: 'Subscribe to product updates',
      type: 'singleCheckbox',
    },
  },
  localization: {
    defaultLanguage: 'en',
    languages: ['en'],
  },
} as unknown as IStructure;

export function loadDemoPageJson(): IStructure {
  if (typeof localStorage === 'undefined') return cloneJson(DEFAULT_DEMO_STRUCTURE);
  try {
    const raw = localStorage.getItem(PAGE_STORAGE_KEY);
    if (!raw) return cloneJson(DEFAULT_DEMO_STRUCTURE);
    const parsed = JSON.parse(raw) as IStructure;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return cloneJson(DEFAULT_DEMO_STRUCTURE);
    return cloneJson(parsed);
  } catch {
    return cloneJson(DEFAULT_DEMO_STRUCTURE);
  }
}

export function clearDemoJson(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(PAGE_STORAGE_KEY);
    localStorage.removeItem(DATA_STORAGE_KEY);
  } catch {}
}

export function saveDemoPageJson(structure: IStructure): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PAGE_STORAGE_KEY, JSON.stringify(structure));
  } catch {}
}

export function loadDemoDataJson(): Record<string, unknown> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(DATA_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return cloneJson(parsed);
  } catch {
    return {};
  }
}

export function saveDemoDataJson(data: Record<string, unknown>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data ?? {}));
  } catch {}
}

// The dev-tools panel (theme/language toggles, JSON reset) is a testing aid
// for whoever is developing the demo — it must never appear for a visitor who
// lands on the public demo directly (e.g. demo.ngxviewbuilder.io/builder with
// no query params at all, bypassing the ?embed=1 check).
export function isLocalDevHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host.startsWith('192.168.');
}

function cloneJson<T>(value: T): T {
  try {
    if (typeof structuredClone === 'function') return structuredClone(value);
  } catch {}
  return JSON.parse(JSON.stringify(value)) as T;
}
