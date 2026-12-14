import {
  ApplicationConfig,
  inject,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { HttpClient, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import {
  provideNgxViewBuilderExtensions,
  provideNgxViewBuilderProjectLayer,
} from '@ngxviewbuilder/runtime';
import { provideNgxViewBuilderTemplates } from '@ngxviewbuilder/plugin-templates';
import { provideNgxViewBuilderLogicMap } from '@ngxviewbuilder/plugin-logic-map';
import { INgxViewBuilderViewDocs, provideNgxViewBuilderDocs } from '@ngxviewbuilder/plugin-docs';
import { demoDataInterceptor } from './demo/demo-data.interceptor';
import { demoApiSessionId, demoSessionInterceptor } from './demo/demo-session.interceptor';
import { provideNgxViewBuilderOpenApi } from '@ngxviewbuilder/plugin-openapi';

const demoSparkIcon = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/>
    <path d="M18.5 3.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/>
    <path d="M5.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/>
  </svg>
`;
const timeIcon = `<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#e3e3e3"><path d="m612-292 56-56-148-148v-184h-80v216l172 172ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-400Zm0 320q133 0 226.5-93.5T800-480q0-133-93.5-226.5T480-800q-133 0-226.5 93.5T160-480q0 133 93.5 226.5T480-160Z"/></svg>`;

const backIcon = `<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#e3e3e3"><path d="m313-440 224 224-57 56-320-320 320-320 57 56-224 224h487v80H313Z"/></svg>`;
const apiIcon = `<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#e3e3e3"><path d="m480-400-80-80 80-80 80 80-80 80Zm-85-235L295-735l185-185 185 185-100 100-85-85-85 85ZM225-295 40-480l185-185 100 100-85 85 85 85-100 100Zm510 0L635-395l85-85-85-85 100-100 185 185-185 185ZM480-40 295-225l100-100 85 85 85-85 100 100L480-40Z"/></svg>`;
const tableEdit = `<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#e3e3e3"><path d="M200-440h240v-160H200v160Zm0-240h560v-80H200v80Zm0 560q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v252q-19-8-39.5-10.5t-40.5.5q-21 4-40.5 13.5T684-479l-39 39-205 204v116H200Zm0-80h240v-160H200v160Zm320-240h125l39-39q16-16 35.5-25.5T760-518v-82H520v160Zm0 360v-123l221-220q9-9 20-13t22-4q12 0 23 4.5t20 13.5l37 37q8 9 12.5 20t4.5 22q0 11-4 22.5T863-300L643-80H520Zm300-263-37-37 37 37ZM580-140h38l121-122-37-37-122 121v38Zm141-141-19-18 37 37-18-19Z"/></svg>`;
const spanner = `<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#e3e3e3"><path d="M686-132 444-376q-20 8-40.5 12t-43.5 4q-100 0-170-70t-70-170q0-36 10-68.5t28-61.5l146 146 72-72-146-146q29-18 61.5-28t68.5-10q100 0 170 70t70 170q0 23-4 43.5T584-516l244 242q12 12 12 29t-12 29l-84 84q-12 12-29 12t-29-12Zm29-85 27-27-256-256q18-20 26-46.5t8-53.5q0-60-38.5-104.5T386-758l74 74q12 12 12 28t-12 28L332-500q-12 12-28 12t-28-12l-74-74q9 57 53.5 95.5T360-440q26 0 52-8t47-25l256 256ZM472-488Z"/></svg>`;
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideHttpClient(withXhr(), withInterceptors([demoDataInterceptor, demoSessionInterceptor])),
    provideRouter(routes),
    provideNgxViewBuilderExtensions({
      svgIcons: {
        demoSpark: demoSparkIcon,
        backIcon: backIcon,
        apiIcon: apiIcon,
        tableEdit: tableEdit,
        spanner: spanner,
        timeIcon: timeIcon,
      },
    }),
    // How a host secures its websocket sources: a browser WebSocket cannot send headers,
    // so the token goes on the url. Runs again before every reconnect, which is where a
    // real host would refresh an expired token.
    provideNgxViewBuilderProjectLayer({
      id: 'demo-websocket-security',
      title: 'Demo websocket security',
      authorizeWebsocket: async ({ url }) => {
        const token = await Promise.resolve('demo-ws-token');
        const separator = url.includes('?') ? '&' : '?';
        // The demo API's sandbox: a browser WebSocket cannot send the X-Demo-Session header.
        const session = url.includes('/api/ws/') ? `&session=${encodeURIComponent(demoApiSessionId())}` : '';
        return { url: `${url}${separator}token=${encodeURIComponent(token)}${session}` };
      },
      // Event streams go out with fetch, outside the HttpClient interceptors.
      authorizeEventStream: () => ({ headers: { 'X-Demo-Session': demoApiSessionId() } }),
    }),
    provideNgxViewBuilderTemplates(),
    provideNgxViewBuilderLogicMap(),
    // The demo CRM API (ngx-view-builder-site, projects/demo-api), proxied at /api.
    provideNgxViewBuilderOpenApi({
      specs: [
        { id: 'demo-crm', url: '/api/openapi.json' },
        { id: 'demo-crm-live', url: '/api/asyncapi.json' },
      ],
    }),
    // Documentation lives on the (demo) server, one JSON document per view code, apart
    // from the view JSON itself. A real host points these two calls at its own API.
    provideNgxViewBuilderDocs({
      storage: () => {
        const http = inject(HttpClient);
        return {
          load: (viewCode) => http.get<INgxViewBuilderViewDocs | null>(`/demo-api/view-docs/${encodeURIComponent(viewCode)}`),
          save: (docs) => http.put(`/demo-api/view-docs/${encodeURIComponent(docs.viewCode)}`, docs),
        };
      },
    }),
    // Design time only. The bridge connects while the builder is mounted and drops with
    // it, so the runtime demo pages never open one. An AI client still needs the pair
    // code shown in the builder before it can touch anything here.
  ],
};
