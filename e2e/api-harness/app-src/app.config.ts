import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideNgxViewBuilderRuntime, provideNgxViewBuilderExtensions, INgxViewBuilderValidatorTypeRegistration, IJexlFunctionRegistration } from '@ngxviewbuilder/runtime';
import { provideNgxViewBuilderTemplates } from '@ngxviewbuilder/plugin-templates';
import { routes } from './app.routes';
import { NoteElementComponent, NoteElementModel } from './note';

const functions: IJexlFunctionRegistration[] = [
  { name: 'vatAmount', args: ['net', 'rate(optional)'], description: 'Net + VAT', example: 'vatAmount({netPrice})',
    handler: (net: unknown, rate?: unknown) => Number(net || 0) * (1 + (Number(rate) || 0.21)) },
];
const validatorTypes: INgxViewBuilderValidatorTypeRegistration[] = [
  { type: 'minWords', label: 'Minimum words', defaultMessage: 'Please write at least {value} words', hasValue: true,
    appliesTo: ['textarea'], isValid: ({ value, validatorValue }) => String(value ?? '').trim().split(/\s+/).filter(Boolean).length >= Number(validatorValue || 0) },
];

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideRouter(routes),
    provideNgxViewBuilderRuntime({ preloadRuntimeServices: true, exposeHeadlessValidationApi: true, headlessValidationApiKey: '__NGX_VIEW_BUILDER__' }),
    provideNgxViewBuilderTemplates(),
    provideNgxViewBuilderExtensions({
      elementGroups: [{ code: 'custom', label: 'Custom', icon: 'acmeLogo', order: 90 }],
      elements: [{ type: 'noteCard', label: 'Note card', icon: 'acmeLogo', groupCode: 'custom', component: NoteElementComponent, model: NoteElementModel,
        properties: { name: { label: 'Name', type: 'text', category: 'general' }, text: { label: 'Text', type: 'textarea', category: 'general' } } }],
      expressionFunctions: functions,
      validatorTypes,
      globalProperties: { trackingId: { label: 'Tracking ID', type: 'text', category: 'general' } },
      svgIcons: { acmeLogo: '<svg viewBox="0 0 24 24"><circle id="acmeLogoCircle" cx="12" cy="12" r="10" fill="currentColor"/></svg>' },
      runtimeVariableContext: { brand: 'acme' },
    }),
  ],
};
