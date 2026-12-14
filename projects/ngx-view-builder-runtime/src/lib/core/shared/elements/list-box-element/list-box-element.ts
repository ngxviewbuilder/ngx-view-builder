import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { ListBoxModel } from '../../models/elements/list-box.model';
import { DataService } from '../../services/data.service';
import { ElementActionService } from '../../services/element-action.service';
import { EventService } from '../../services/event.service';
import { StateService } from '../../services/state.service';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'list-box-element',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper],
  templateUrl: './list-box-element.html',
  styleUrl: './list-box-element.scss',
})
export class ListBoxElement implements OnInit, OnDestroy {
  model = input.required<ListBoxModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-list-box', 'list-box');

  selectedValues = signal<Set<string>>(new Set());

  dataSourceLoaded = signal<boolean>(false);

  isEditorView = signal<boolean>(StateService.isEditor());

  private dataVersion = signal(0);

  isMultiple = computed<boolean>(() => this.model()?.selectionMode === 'multiple');

  visibleOptions = computed<any[]>(() => {
    this.dataVersion();
    return this.model()?.options ?? [];
  });

  dataSourceLoading = computed(
    () => Boolean(this.model().dataSource) && !this.dataSourceLoaded() && !this.isEditorView(),
  );

  private readonly injector = inject(Injector);

  private readonly dataService = inject(DataService);

  private readonly eventService = inject(EventService);

  private readonly elementActionService = inject(ElementActionService);

  private readonly onDataSourceLoadedHandler = (): void => {
    this.dataSourceLoaded.set(true);
    this.dataVersion.update((v) => v + 1);
  };

  private readonly onDataValueChangedHandler = (): void => {
    this.dataVersion.update((v) => v + 1);
  };

  ngOnInit(): void {
    const isAlreadyLoaded = !this.model().dataSource || !!this.model().dataSourceLoaded;
    this.dataSourceLoaded.set(isAlreadyLoaded);
    this.isEditorView.set(StateService.isEditor());
    this.model().afterDataSourceLoad.add(this.onDataSourceLoadedHandler);
    this.dataService.onValueChanged.add(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.add(this.onDataValueChangedHandler);

    this.syncFromValue(this.model()?.value);

    effect(
      () => {
        const dataPath = String(this.model()?.dataPath ?? '').trim();
        if (!dataPath) return;
        const latest = this.dataService.getValue(dataPath);
        if (!Object.is(this.model().value, latest)) {
          this.model().value = latest;
        }
        this.syncFromValue(this.model()?.value);
      },
      { injector: this.injector },
    );
  }

  ngOnDestroy(): void {
    this.model().afterDataSourceLoad.remove(this.onDataSourceLoadedHandler);
    this.dataService.onValueChanged.remove(this.onDataValueChangedHandler);
    this.eventService.afterPropertyChanged.remove(this.onDataValueChangedHandler);
  }

  isSelected(option: any): boolean {
    return this.selectedValues().has(String(option?.value ?? ''));
  }

  onItemClick(option: any, event: Event): void {
    event.preventDefault();
    if (this.isInteractionLocked()) return;
    const val = String(option?.value ?? '');
    const current = new Set(this.selectedValues());

    if (this.isMultiple()) {
      current.has(val) ? current.delete(val) : current.add(val);
    } else {
      if (current.has(val)) {
        current.clear();
      } else {
        current.clear();
        current.add(val);
      }
    }

    this.selectedValues.set(current);
    const nextValue = this.isMultiple()
      ? Array.from(current)
      : (Array.from(current)[0] ?? null);

    this.model().value = nextValue;

    const dataPath = String(this.model().dataPath ?? '').trim();
    if (dataPath) {
      void this.dataService.setValue(dataPath, nextValue);
    }

    this.runActions('change', option);
  }

  onItemKeydown(option: any, event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.onItemClick(option, event);
    }
  }

  private syncFromValue(value: unknown): void {
    if (Array.isArray(value)) {
      this.selectedValues.set(new Set(value.map((v) => String(v))));
    } else if (value !== null && value !== undefined && value !== '') {
      this.selectedValues.set(new Set([String(value)]));
    } else {
      this.selectedValues.set(new Set());
    }
  }

  private runActions(trigger: ElementActionTrigger, option?: any): void {
    const currentValue = this.model().value;
    const elementName = String(this.model().name ?? '').trim();
    const runtimeContext: Record<string, unknown> = {
      value: currentValue,
      item: option ?? null,
      row: null,
    };
    if (elementName) runtimeContext[elementName] = currentValue;
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      trigger,
      runtimeContext,
    );
  }

  private isInteractionLocked(): boolean {
    const model = this.model();
    if (!model) return false;
    if (Boolean((model as Record<string, unknown>)['__pfInteractionLocked'])) return true;
    return this.dataSourceLoading() || Boolean(model.disabled) || Boolean(model.readOnly);
  }
}
