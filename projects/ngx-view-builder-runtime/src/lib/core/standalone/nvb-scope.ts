import { ChangeDetectionStrategy, Component, OnDestroy, effect, inject, input, model } from '@angular/core';
import { isEqual } from 'lodash-es';
import { NGX_VIEW_BUILDER_RUNTIME_INSTANCE_PROVIDERS } from '../shared/providers/ngx-view-builder-instance.providers';
import { DataService } from '../shared/services/data.service';
import { NgxViewBuilderApiService } from '../shared/services/ngx-view-builder-api.service';
import { bridgeNgxViewBuilderApiEvents } from '../shared/services/ngx-view-builder-api-event-bridge';
import { NvbElementContextService } from './nvb-element-context.service';

/**
 * Gives the `<nvb-element>` children inside it one shared data object and one shared
 * structure, which is what lets them see each other: `visibleIf`, `disableIf` and
 * cross-field validators all resolve against sibling names.
 *
 * The services come from the same instance provider list the runtime uses, so two scopes
 * on one page never share state.
 */
@Component({
  selector: 'nvb-scope',
  exportAs: 'nvbScope',
  // The token stylesheet keys off this class, exactly as the runtime container does.
  // Without it every element falls back to the inline defaults in its own SCSS.
  host: { class: 'nvb-root' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<ng-content />',
  styles: `
    :host {
      display: block;
    }
  `,
  providers: [...NGX_VIEW_BUILDER_RUNTIME_INSTANCE_PROVIDERS, NvbElementContextService],
})
export class NvbScope implements OnDestroy {
  data = model<Record<string, unknown>>({});

  /**
   * Switches both translation systems: the library's own UI strings and, when
   * `translations` is given, the labels and placeholders of the elements inside.
   */
  language = input<string | null>(null);

  /**
   * Label translations, keyed by language then by translation key, exactly as the builder
   * exports them in a view's `localization.texts`.
   */
  translations = input<Record<string, Record<string, string>> | null>(null);

  private readonly context = inject(NvbElementContextService);

  private readonly dataService = inject(DataService);

  /**
   * This scope's own API, for reaching exactly this scope when several are on a page.
   * Created eagerly: constructing the scope's API instance is what replays the host's
   * registrations (expression functions, validator types, custom elements) into the
   * scope's own services.
   */
  readonly api = inject(NgxViewBuilderApiService);

  /**
   * The host's API, usually the root one. The scope's own instance forwards its events
   * there, as the runtime component does, so a root subscription hears scopes too.
   */
  private readonly hostApi = inject(NgxViewBuilderApiService, { skipSelf: true, optional: true });

  private readonly disposeApiEventBridge = bridgeNgxViewBuilderApiEvents(this.api, this.hostApi);

  private readonly disposeDataSubscription: () => void;

  constructor() {
    // Both directions compare before writing. A flag set around the write-back would not
    // work: effects run after the write, not during it, so by the time this one sees the
    // value the flag is already back down and the round trip loops.
    effect(() => {
      const incoming = this.data();
      if (isEqual(incoming, this.publicData())) {
        return;
      }
      // The library's own keys (__route, __variables...) stay in the scope's data.
      const internal = Object.fromEntries(
        Object.entries(this.context.getData()).filter(([key]) => key.startsWith('__')),
      );
      this.context.setData({ ...internal, ...incoming });
    });
    effect(() => {
      this.context.setLanguage(this.language());
    });
    effect(() => {
      this.context.setContentTranslations(this.translations());
    });
    const handler = (): void => {
      const current = this.publicData();
      if (isEqual(current, this.data())) {
        return;
      }
      this.data.set(current);
    };
    // onDataMutated, not onValueChanged: the latter only fires for user interaction, so a
    // value written by an expression would never reach the host.
    this.dataService.onDataMutated.add(handler);
    this.disposeDataSubscription = () => this.dataService.onDataMutated.remove(handler);
  }

  ngOnDestroy(): void {
    this.disposeApiEventBridge();
    this.disposeDataSubscription();
  }

  /** The scope's data as the host sees it: without the library's own `__` keys. */
  private publicData(): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(this.context.getData()).filter(([key]) => !key.startsWith('__')),
    );
  }
}
