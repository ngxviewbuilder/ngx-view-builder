import { Routes } from '@angular/router';
export const routes: Routes = [
  { path: 'builder', loadComponent: () => import('./builder-page').then(m => m.BuilderPageComponent) },
  { path: 'runtime', loadComponent: () => import('./runtime-page').then(m => m.RuntimePageComponent) },
  { path: 'standalone', loadComponent: () => import('./standalone-page').then(m => m.StandalonePage) },
  { path: 'validator', loadComponent: () => import('./validator-page').then(m => m.ValidatorPage) },
  { path: '', redirectTo: 'runtime', pathMatch: 'full' },
];
