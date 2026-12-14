import {
  Component,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ElementBaseModel } from '../../models/structure/element-base.model';
import { EventService } from '../../services/event.service';
import { BaseModel } from '../../models/abstract/base';
import { ElementFocusService } from '../../services/element-focus.service';
import { StateService } from '../../services/state.service';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { buildFocusKey } from '../../utils/focus-key';

import { createElementTestId } from '../../utils/element-test-id';
@Component({
  selector: 'dynamic-table-column',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DynamicTextPipe],
  templateUrl: './dynamic-table-column.html',
  styleUrl: './dynamic-table-column.scss',
})
export class DynamicTableColumn implements OnInit, OnDestroy {
  model = input<ElementBaseModel>();

  /** The table's answer to "is this column required right now", worked out on the cells. */
  required = input<boolean | null>(null);

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-dynamic-table-column', 'dynamic-table-column');

  focusedElementName = signal<string>(null);

  isEditor = signal<boolean>(false);

  // Property edits mutate the column model in place, so nothing the template
  // reads changes identity. Bumping this signal is what re-checks this OnPush
  // header cell after the context menu toggles required/hidden.
  propertyVersion = signal<number>(0);

  eventService = inject(EventService);

  elementFocusService = inject(ElementFocusService);
  private readonly onElementFocusHandler = (event: { payload?: unknown }): void => {
    this.focusedElementName.set(this.resolveFocusKey(event.payload));
  };

  private readonly onAfterPropertyChangedHandler = (): void => {
    this.propertyVersion.update((version) => version + 1);
  };

  ngOnInit(): void {
    this.eventService.onElementFocus.add(this.onElementFocusHandler);
    this.eventService.afterPropertyChanged.add(this.onAfterPropertyChangedHandler);
    this.isEditor.set(StateService.isEditor());
  }
  ngOnDestroy(): void {
    this.eventService.onElementFocus.remove(this.onElementFocusHandler);
    this.eventService.afterPropertyChanged.remove(this.onAfterPropertyChangedHandler);
  }

  isRequired(): boolean {
    this.propertyVersion();
    return this.required() ?? Boolean(this.model()?.required);
  }

  isHidden(): boolean {
    this.propertyVersion();
    return Boolean(this.model()?.hidden);
  }

  focusColumn(): void {
    if (!this.isEditor()) {
      return;
    }
    this.elementFocusService.setFocus(this.model());
  }

  onMouseDown(event: MouseEvent): void {
    if (!this.isEditor()) {
      return;
    }
    event.stopPropagation();
    this.focusColumn();
  }

  onContextMenu(event: MouseEvent): void {
    if (!this.isEditor()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const model = this.model();
    if (!model) {
      return;
    }
    this.focusColumn();
    this.eventService.onElementContextMenuRequested.fire({
      payload: {
        ownerName: String(model.parentElement?.name ?? '').trim(),
        model,
        clientX: event.clientX,
        clientY: event.clientY,
      },
    });
  }
  resolveFocusKey(target: unknown): string {
    return buildFocusKey(target);
  }
}
