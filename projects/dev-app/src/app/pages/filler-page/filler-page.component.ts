import {
  AfterViewInit,
  Component,
  HostBinding,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import {
  ForgeInitializerService,
  INgxViewBuilderRenderEvent,
  IStructure,
  NgxViewBuilderApiService,
  NgxViewBuilderRuntime,
} from '@ngxviewbuilder/runtime';
import {
  isLocalDevHost,
  loadDemoDataJson,
  loadDemoPageJson,
  saveDemoDataJson,
} from '../../demo/demo-config';
import { DevToolsPanelComponent } from '../../shared/dev-tools-panel/dev-tools-panel.component';

@Component({
  selector: 'app-filler-page',
  imports: [NgxViewBuilderRuntime, DevToolsPanelComponent],
  templateUrl: './filler-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './filler-page.component.scss',
})
export class FillerPageComponent implements OnInit, OnDestroy, AfterViewInit {
  private forgeInitializer = inject(ForgeInitializerService);
  private ngxViewBuilderApi = inject(NgxViewBuilderApiService);

  @ViewChild(NgxViewBuilderRuntime) runtimeComponent?: NgxViewBuilderRuntime;

  readonly pageJson = signal<IStructure>(loadDemoPageJson());
  readonly dataInput = signal<Record<string, unknown>>(loadDemoDataJson());
  readonly theme = signal<'light' | 'dark'>('light');
  readonly language = signal<string>('en');
  readonly embedMode = signal<boolean>(false);
  readonly isLocalDev = isLocalDevHost();

  @HostBinding('class.filler-page--dark')
  get isDarkTheme(): boolean {
    return this.theme() === 'dark';
  }

  private readonly onHostMessage = (event: MessageEvent): void => {
    const data = event.data as { type?: string; theme?: string } | null;
    if (data?.type === 'nvb-theme' && (data.theme === 'light' || data.theme === 'dark')) {
      this.theme.set(data.theme);
    }
  };

  constructor() {
    this.forgeInitializer.load({ preloadRuntimeServices: true });
  }
  ngAfterViewInit(): void {
    this.ngxViewBuilderApi.onAfterRender.add((e: INgxViewBuilderRenderEvent) => {
      console.log(e);
    });

    this.ngxViewBuilderApi.onAfterRender;
  }

  ngOnInit(): void {
    const query = new URLSearchParams(window.location.search);
    this.embedMode.set(query.get('embed') === '1');
    const themeParam = query.get('theme');
    if (themeParam === 'light' || themeParam === 'dark') {
      this.theme.set(themeParam);
    }
    window.addEventListener('message', this.onHostMessage);
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.onHostMessage);
  }

  resetStructureJson(): void {
    localStorage.removeItem('ngx-view-builder.test-app.page-json.v1');
    this.pageJson.set(loadDemoPageJson());
  }

  resetDataJson(): void {
    localStorage.removeItem('ngx-view-builder.test-app.data-json.v1');
    this.dataInput.set({});
  }

  saveDataJson(): void {
    const data = this.runtimeComponent?.getDataSnapshot() ?? {};
    saveDemoDataJson(data);
    this.dataInput.set({ ...data });
  }
}
