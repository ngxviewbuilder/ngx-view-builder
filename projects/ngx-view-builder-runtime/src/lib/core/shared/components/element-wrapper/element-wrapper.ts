import { toTestIdToken } from '../../utils/element-test-id';
import {
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { markForCheckOnPropertyChange } from '../../utils/mark-for-check-on-property-change';
import { ElementBaseModel } from '../../models/structure/element-base.model';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
import { ElementActionService } from '../../services/element-action.service';
import { TooltipComponent } from '../../common-components/tooltip/tooltip.component';
import { ValidatorService } from '../../services/validator.service';
import { resolveFixedViewport } from '../../utils/fixed-viewport';
import { StateService } from '../../services/state.service';
import { StructureService } from '../../services/structure.service';
import { NvbIcon } from '../nvb-icon/nvb-icon';

@Component({
  selector: 'element-wrapper',
  exportAs: 'elementWrapper',
  imports: [DynamicTextPipe, TooltipComponent, UiTranslatePipe, NvbIcon],
  templateUrl: './element-wrapper.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './element-wrapper.scss',
})
export class ElementWrapper implements OnInit {
  model = input<ElementBaseModel>(null);
  controlIdInput = input<string | null | undefined>(undefined);
  labelForInput = input<string | null | undefined>(undefined);
  groupRole = input<string | null>(null);

  /**
   * The group roles that may carry aria-readonly. Any other wrapper leaves it to the control
   * inside, which has its own readonly state; on a plain div it is not allowed at all.
   */
  protected readonly readonlyRoles = new Set(['radiogroup', 'listbox', 'grid', 'tree', 'treegrid']);
  showTextWrapperInput = input<boolean>(true);

  required = signal<boolean>(false);

  isRowColumn = signal<boolean>(false);

  /** Suppresses the field label without changing anything else about the layout. */
  labelHidden = signal<boolean>(false);

  isReady = signal<boolean>(true);

  labelTooltipVisible = signal<boolean>(false);

  labelTooltipTop = signal<number | null>(null);

  labelTooltipLeft = signal<number | null>(null);

  columnErrorVisible = signal<boolean>(false);

  columnErrorTop = signal<number | null>(null);

  columnErrorLeft = signal<number | null>(null);

  columnErrorPlacement = signal<'below' | 'above'>('below');

  /** Pending re-measure frame, cancelled when the bubble is hidden again. */
  private columnErrorFrameId: number | null = null;

  private elementActionService = inject(ElementActionService);

  private validatorService = inject(ValidatorService);

  private structureService = inject(StructureService);

  /**
   * Every element renders inside this wrapper; marking it also marks the element view
   * above it, so label, asterisk, disabled and read-only state follow property writes
   * whatever the element type.
   */
  private readonly propertyChangeRefresh = markForCheckOnPropertyChange(() => this.model());

  isEditor = signal<boolean>(StateService.isEditor());

  elementHoverTitle = computed(() => {
    if (!this.isEditor()) {
      return null;
    }
    const name = String(this.model()?.name ?? '').trim();
    return name || null;
  });

  /**
   * The token every `data-testid` on this field is built from.
   *
   * `dataPath`, not `name`: a repeater cell carries its column's name in every row
   * (`...column` is spread into the row model), so a name based id repeats as many
   * times as there are rows and `querySelector` only ever finds the first one. The
   * data path is the element's real address - `contacts[2].email` - and for a plain
   * top level element it is identical to the name, so nothing else changes.
   */
  // Plain functions, not computed: deleting a repeater row above this one rewrites
  // the model's dataPath in place, which a computed never sees, so the ids kept
  // naming the row the field was first drawn in.
  // Both also read `rowPathsVersion`, so a row renumbered by a delete above it redraws
  // them even though its model object, and so this component's input, stayed the same.
  readonly testId = (): string | null => {
    this.structureService.rowPathsVersion();
    return toTestIdToken(this.model()?.dataPath) || toTestIdToken(this.model()?.name) || null;
  };

  private readonly baseId = (): string | null => {
    this.structureService.rowPathsVersion();
    const explicitId = String(this.controlIdInput() ?? '').trim();
    if (explicitId) {
      return explicitId;
    }
    // The data path, so the same field in every row of a repeater gets its own id
    // and its <label for> names it, not the first row's field.
    const modelPath = String(this.model()?.dataPath ?? '').trim();
    if (modelPath) {
      return this.slugify(modelPath);
    }
    const modelName = String(this.model()?.name ?? '').trim();
    if (modelName) {
      return this.slugify(modelName);
    }
    const modelLabel = String(this.model()?.label ?? '').trim();
    if (modelLabel) {
      return `nvb-field-${this.slugify(modelLabel)}`;
    }
    return null;
  };

  ngOnInit(): void {
    this.isEditor.set(StateService.isEditor());
    if (this.model()?.parentElement && this.model()?.parentElement.type === 'dynamicTable') {
      this.isRowColumn.set(true);
    }
    // A table cell keeps the element's natural appearance - only the field label
    // is dropped, because the column header already names the value.
    this.labelHidden.set(
      this.isRowColumn() || Boolean((this.model() as Record<string, unknown>)?.['__nvbHideLabel']),
    );
    void this.runLoadLifecycle();
  }

  private async runLoadLifecycle(): Promise<void> {
    if (StateService.isEditor()) {
      return;
    }
    const elementModel = this.model();
    if (!elementModel) {
      return;
    }
    const actions = elementModel.events ?? [];
    if (!Array.isArray(actions) || actions.length === 0) {
      return;
    }
    const runtimeContext = this.createRuntimeContext(elementModel);
    const hasBeforeLoad = actions.some((action) => action?.trigger === 'beforeLoad');
    if (hasBeforeLoad) {
      this.isReady.set(false);
      await this.elementActionService.runActions(
        elementModel,
        actions,
        'beforeLoad',
        runtimeContext,
      );
    }
    this.isReady.set(true);
    await this.elementActionService.runActions(elementModel, actions, 'onLoad', runtimeContext);
    queueMicrotask(() => {
      void this.elementActionService.runActions(elementModel, actions, 'afterLoad', runtimeContext);
    });
  }

  private createRuntimeContext(model: ElementBaseModel): Record<string, unknown> {
    const currentValue = model.value;
    const elementName = String(model.name ?? '').trim();
    const context: Record<string, unknown> = {
      value: currentValue,
      item: null,
      row: null,
    };
    if (elementName) {
      context[elementName] = currentValue;
    }
    return context;
  }

  hasLabelTooltip(): boolean {
    return String(this.model()?.['labelTooltip'] ?? '').trim().length > 0;
  }

  setLabelTooltipVisible(visible: boolean, event?: Event): void {
    if (!this.hasLabelTooltip()) {
      this.labelTooltipVisible.set(false);
      return;
    }
    if (visible && event) {
      const target = event.currentTarget as HTMLElement | null;
      if (target) {
        const rect = target.getBoundingClientRect();
        // The tooltip is `position: fixed`, so a transform on any host ancestor would
        // otherwise pull it away from the label it belongs to.
        const fixedViewport = resolveFixedViewport(target);
        this.labelTooltipTop.set(Math.round(rect.top - fixedViewport.top));
        this.labelTooltipLeft.set(Math.round(rect.left + rect.width / 2 - fixedViewport.left));
      }
    }
    this.labelTooltipVisible.set(visible);
  }

  /**
   * Shows the per-cell error bubble, positioned in viewport coordinates.
   *
   * A `dynamicTable` draws its frame on `.nvb-dynamic-table-surface` and clips the
   * cells to it with `overflow: hidden`, which is what lets the collapsed border
   * round its corners. An absolutely positioned bubble is clipped by that same
   * rule, so the message for a cell in the last row disappeared under the table
   * edge with no way to read it. Fixed positioning takes the bubble out of the
   * clip, and `resolveFixedViewport` is what keeps "fixed" honest when a host
   * ancestor has a transform.
   */
  setColumnErrorVisible(visible: boolean, event?: Event): void {
    this.cancelColumnErrorFrame();
    if (!visible) {
      this.columnErrorVisible.set(false);
      return;
    }
    const trigger = event?.currentTarget as HTMLElement | null;
    if (!trigger) {
      this.columnErrorVisible.set(false);
      return;
    }
    this.positionColumnError(trigger);
    this.columnErrorVisible.set(true);
    // The height measured a moment ago came from a bubble that was still parked
    // at its unpositioned default, where it can lay out wider - and so wrap to
    // fewer lines - than the one about to be shown. Measure again now that it
    // sits where it belongs, so a bubble that does not fit below still flips.
    if (typeof requestAnimationFrame !== 'function') {
      return;
    }
    this.columnErrorFrameId = requestAnimationFrame(() => {
      this.columnErrorFrameId = null;
      if (!this.columnErrorVisible() || !trigger.isConnected) {
        return;
      }
      this.positionColumnError(trigger);
    });
  }

  /**
   * Places the per-cell error bubble in viewport coordinates.
   *
   * A `dynamicTable` draws its frame on `.nvb-dynamic-table-surface` and clips
   * the cells to it with `overflow: hidden`, which is what lets the collapsed
   * border round its corners. An absolutely positioned bubble is clipped by that
   * same rule, so the message for a cell in the last row disappeared under the
   * table edge with no way to read it. Fixed positioning takes the bubble out of
   * the clip, and `resolveFixedViewport` is what keeps "fixed" honest when a
   * host ancestor has a transform.
   */
  private positionColumnError(trigger: HTMLElement): void {
    const rect = trigger.getBoundingClientRect();
    const dialog =
      trigger.parentElement?.querySelector<HTMLElement>('.nvb-field__column-error-dialog') ?? null;
    // Resolved from the bubble: this is the rectangle its own top/left are laid
    // out against, so the client coordinates below are converted into it. It is
    // the window unless a host ancestor has a transform; the room check that
    // follows stays in client coordinates either way.
    const origin = resolveFixedViewport(dialog ?? trigger);
    // Below the icon by default; above it when the bubble would run off the
    // bottom of the window, the one place fixed positioning cannot rescue it.
    const dialogHeight = dialog?.offsetHeight ?? 0;
    const gap = 5;
    const windowHeight = typeof window === 'undefined' ? 0 : (window.innerHeight ?? 0);
    const spaceBelow = windowHeight - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const placement: 'below' | 'above' =
      dialogHeight > 0 && spaceBelow < dialogHeight && spaceAbove >= dialogHeight
        ? 'above'
        : 'below';
    this.columnErrorPlacement.set(placement);
    this.columnErrorLeft.set(Math.round(rect.left + rect.width / 2 - origin.left));
    this.columnErrorTop.set(
      Math.round((placement === 'above' ? rect.top - gap : rect.bottom + gap) - origin.top),
    );
  }

  private cancelColumnErrorFrame(): void {
    if (this.columnErrorFrameId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.columnErrorFrameId);
    }
    this.columnErrorFrameId = null;
  }

  shouldShowErrors(): boolean {
    this.validatorService.getValidationRenderVersion();
    if (!Array.isArray(this.model()?.errors) || this.model().errors.length === 0) {
      return false;
    }
    return this.validatorService.isElementValidationVisible(this.model());
  }

  /**
   * The label is on the page, so a control can point aria-labelledby at it. A label that is
   * hidden, or not drawn at all as in a table cell, leaves the control to name itself with
   * aria-label instead of referring to an element that does not exist.
   */
  hasLabelText(): boolean {
    return (
      this.labelTextPresent() &&
      !this.labelHidden() &&
      !this.isRowColumn() &&
      this.showTextWrapperInput() !== false
    );
  }

  private labelTextPresent(): boolean {
    return String(this.model()?.label ?? '').trim().length > 0;
  }

  hasDescription(): boolean {
    return String(this.model()?.description ?? '').trim().length > 0;
  }

  /**
   * The required marker qualifies a label, so it is not enough on its own to open
   * a label row - an element whose label was cleared would otherwise keep a red
   * asterisk floating above the field with nothing to qualify.
   */
  showLabelRow(): boolean {
    if (this.labelHidden()) {
      return false;
    }
    return this.labelTextPresent() || this.hasLabelTooltip();
  }

  showTextWrapper(): boolean {
    if (this.showTextWrapperInput() === false) {
      return false;
    }
    if (this.isRowColumn()) {
      return false;
    }
    return this.showLabelRow() || this.hasDescription();
  }

  controlId(): string | null {
    return this.baseId();
  }

  labelFor(): string | null {
    const explicitValue = this.labelForInput();
    if (explicitValue === null) {
      return null;
    }
    const normalizedExplicitValue = String(explicitValue ?? '').trim();
    if (normalizedExplicitValue) {
      return normalizedExplicitValue;
    }
    return this.controlId();
  }

  labelId(): string | null {
    return this.partId('label');
  }

  descriptionId(): string | null {
    return this.hasDescription() ? this.partId('description') : null;
  }

  errorId(): string | null {
    return this.shouldShowErrors() ? this.partId('error') : null;
  }

  partId(part: string): string | null {
    const baseId = this.baseId();
    const normalizedPart = String(part ?? '').trim();
    if (!baseId || !normalizedPart) {
      return null;
    }
    return `${baseId}-${normalizedPart}`;
  }

  describedByIds(...ids: Array<string | null | undefined | false>): string | null {
    const resolvedIds = [this.descriptionId(), this.errorId(), ...ids]
      .map((value) => String(value ?? '').trim())
      .filter(Boolean);
    if (resolvedIds.length === 0) {
      return null;
    }
    return resolvedIds.join(' ');
  }

  isInvalid(): boolean {
    return this.shouldShowErrors();
  }

  private slugify(value: string): string {
    return `nvb-field-${String(value ?? '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+/, '')
      .replace(/-+$/, '')
      .slice(0, 64)}`;
  }
}
