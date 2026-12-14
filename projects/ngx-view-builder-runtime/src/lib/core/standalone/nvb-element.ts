import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { IElementActionRunEvent } from '../shared/interfaces/element/element-action.interface';
import { RowModel } from '../shared/models/structure/row.model';
import { DataService } from '../shared/services/data.service';
import { ElementActionService } from '../shared/services/element-action.service';
import { IconSvgService } from '../shared/services/icon-svg.service';
import { INvbElementEntry, NvbElementContextService } from './nvb-element-context.service';
import { NvbRows } from './nvb-rows';
import { NvbScope } from './nvb-scope';
import { NvbTab } from './nvb-tab';

/** Payload of `<nvb-element (valueChange)>`. */
export interface INvbElementValueChange {
  /** The element's name, which is also its key in the scope data. */
  name: string;

  value: unknown;

  previousValue: unknown;
}

/**
 * Renders one built-in element outside the runtime, configured with the element's own
 * JSON - the same JSON the builder saves, so a definition can be moved from a saved view
 * into a hand written template unchanged.
 *
 * Inside `<nvb-scope>` it shares that scope's data and structure, so `visibleIf` and
 * validators can reference sibling elements by name. On its own it falls back to the root
 * context.
 *
 * Nesting expresses containment:
 *
 * ```html
 * <nvb-element type="dialog" [config]="dialogConfig">
 *   <nvb-element type="text" [config]="{ name: 'street' }" />
 * </nvb-element>
 * ```
 *
 * A nested tag renders nothing itself. It only contributes its definition and its place
 * in the tree, and the container above it decides where and how many times it appears.
 */
@Component({
  selector: 'nvb-element',
  // The token stylesheet keys off `.nvb-root`, so an element standing on its own carries
  // it and gets the tokens. Inside a scope the class is deliberately left off: the class
  // *declares* every token, so a second one nested in the first would redeclare them and
  // swallow any theme override set on the scope.
  host: { '[class.nvb-root]': '!scope' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NvbRows],
  template: `
    @if (rows().length > 0) {
      <nvb-rows [rows]="rows()" />
    }
    <!-- Children are declarations, not output. They register themselves and render nothing. -->
    <ng-content />
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class NvbElement implements AfterViewInit, OnDestroy {
  type = input.required<string>();

  config = input<Record<string, unknown>>({});

  /**
   * Fires when this element runs one of its configured actions - a button click being the
   * obvious one. The action still does whatever its `type` says; this is the host's chance
   * to react to it, or to run host code for an action that has only an `actionCode`.
   */
  action = output<IElementActionRunEvent>();

  /**
   * Fires whenever this element's own value changes, whoever changed it: the user typing,
   * an expression on another element computing into it, or the host replacing the scope
   * data. For a whole form at once use `<nvb-scope [(data)]>` instead - this is the per
   * element shortcut.
   */
  valueChange = output<INvbElementValueChange>();

  /** Empty for a nested element: its container renders it. */
  protected readonly rows = signal<RowModel[]>([]);

  private readonly context = inject(NvbElementContextService);

  /** Null when the element stands on its own; drives the `.nvb-root` class above. */
  protected readonly scope = inject(NvbScope, { optional: true });

  private readonly parent = inject(NvbElement, { optional: true, skipSelf: true });

  /** Set when this element sits inside an `<nvb-tab>` of the parent tabs element. */
  private readonly tab = inject(NvbTab, { optional: true, skipSelf: true });

  readonly entry: INvbElementEntry = {
    type: '',
    config: {},
    parent: this.parent?.entry ?? null,
    tabValue: null,
  };

  private readonly elementActionService = inject(ElementActionService);

  private readonly dataService = inject(DataService);

  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly iconSvgService = inject(IconSvgService);

  private iconObserver: MutationObserver | null = null;

  private renderingIcons = false;

  // onDataMutated, not onValueChanged: the latter only fires for user interaction, so a
  // value written by an expression would never reach the host.
  private readonly onDataMutatedHandler = (event: {
    dataPath?: string;
    newValue?: unknown;
    oldValue?: unknown;
  }): void => {
    const ownName = this.context.getName(this.entry);
    if (!ownName || String(event?.dataPath ?? '').trim() !== ownName) {
      return;
    }
    this.valueChange.emit({
      name: ownName,
      value: event?.newValue,
      previousValue: event?.oldValue,
    });
  };

  private readonly onActionRunHandler = (event: IElementActionRunEvent): void => {
    // The service is scoped to the whole `<nvb-scope>`, so every element in it hears every
    // action. Only re-emit the ones this tag owns.
    const ownName = this.context.getName(this.entry);
    const senderName = String((event?.element as { name?: string } | null)?.name ?? '').trim();
    if (!ownName || senderName !== ownName) {
      return;
    }
    this.action.emit(event);
  };

  constructor() {
    // Registering from an effect rather than a field initialiser is what makes the inputs
    // readable, and it re-registers when the definition changes instead of ignoring it.
    effect(() => {
      this.entry.type = this.type();
      this.entry.config = this.config() ?? {};
      this.entry.tabValue = this.tab ? String(this.tab.value() ?? '').trim() || null : null;
      this.context.register(this.entry, this.rows);
    });
    this.elementActionService.onActionRun.add(this.onActionRunHandler);
    this.dataService.onDataMutated.add(this.onDataMutatedHandler);
  }

  /**
   * Turns the elements' icon ligatures into the inline SVG the library ships with, the
   * same swap `DomInstrumentationService` performs for the runtime. Without it a host
   * application would have to install the Material Symbols font before a built-in element
   * looked right, which is not something using one text input should ever ask for.
   *
   * Only a top level tag does it: a nested one renders nothing of its own, its definition
   * ends up in the DOM of the container above it, which is a top level tag itself.
   */
  ngAfterViewInit(): void {
    if (this.parent || typeof MutationObserver === 'undefined') {
      return;
    }
    // The rows land a microtask after this hook, so the observer - not this first call -
    // is what catches the initial render, along with every accordion section, dialog and
    // tab panel that appears later.
    this.iconObserver = new MutationObserver(() => this.renderIcons());
    this.iconObserver.observe(this.hostRef.nativeElement, { subtree: true, childList: true });
    this.renderIcons();
  }

  ngOnDestroy(): void {
    this.elementActionService.onActionRun.remove(this.onActionRunHandler);
    this.dataService.onDataMutated.remove(this.onDataMutatedHandler);
    this.context.unregister(this.entry);
    this.iconObserver?.disconnect();
    this.iconObserver = null;
  }

  private renderIcons(): void {
    if (this.renderingIcons) {
      return;
    }
    this.renderingIcons = true;
    const host = this.hostRef.nativeElement;
    // Replacing a ligature span with its SVG is itself a childList mutation, so the
    // observer has to be off while that happens or it keeps re-triggering itself.
    this.iconObserver?.disconnect();
    try {
      this.iconSvgService.applyLegacyMaterialIcons(host);
      this.iconSvgService.applyIconSlots(host);
    } finally {
      this.iconObserver?.observe(host, { subtree: true, childList: true });
      this.renderingIcons = false;
    }
  }
}
