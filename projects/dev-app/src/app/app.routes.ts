import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'builder',
  },
  {
    path: 'builder',
    loadComponent: () =>
      import('./pages/builder-page/builder-page.component').then((m) => m.BuilderPageComponent),
  },
  {
    path: 'filler',
    loadComponent: () =>
      import('./pages/filler-page/filler-page.component').then((m) => m.FillerPageComponent),
    children: [
      {
        path: 'new',
        loadComponent: () =>
          import('./pages/filler-new-page/filler-new-page.component').then(
            (m) => m.FillerNewPageComponent,
          ),
      },
    ],
  },
  {
    path: 'ngx-ui',
    loadComponent: () =>
      import('./pages/ngx-ui-page/ngx-ui-page.component').then(
        (m) => m.NgxUiPageComponent,
      ),
  },
  {
    path: 'expression-test',
    loadComponent: () =>
      import('./pages/expression-test-page/expression-test-page.component').then(
        (m) => m.ExpressionTestPageComponent,
      ),
  },
  {
    path: 'perf-test',
    loadComponent: () =>
      import('./pages/perf-test-page/perf-test-page.component').then(
        (m) => m.PerfTestPageComponent,
      ),
  },
  {
    path: 'logic-test',
    loadComponent: () =>
      import('./pages/logic-test-page/logic-test-page.component').then(
        (m) => m.LogicTestPageComponent,
      ),
  },
  {
    path: 'live-test',
    loadComponent: () =>
      import('./pages/live-test-page/live-test-page.component').then((m) => m.LiveTestPageComponent),
  },
  {
    path: 'ws-test',
    loadComponent: () =>
      import('./pages/ws-test-page/ws-test-page.component').then((m) => m.WsTestPageComponent),
  },
  {
    path: 'scope-test',
    loadComponent: () =>
      import('./pages/scope-test-page/scope-test-page.component').then(
        (m) => m.ScopeTestPageComponent,
      ),
  },
  {
    path: 'feature-test',
    loadComponent: () =>
      import('./pages/feature-test-page/feature-test-page.component').then(
        (m) => m.FeatureTestPageComponent,
      ),
  },
  {
    path: '**',
    redirectTo: 'builder',
  },
];
