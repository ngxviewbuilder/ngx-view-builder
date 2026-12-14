import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { ITableColumnConfig } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { createUuid } from '@ngxviewbuilder/runtime';
import { createTableColumnFocusPayload, ElementFocusService } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'table-columns-attribute',
  imports: [DragDropModule, NvbIcon, UiTranslatePipe],
  templateUrl: './table-columns-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './table-columns-attribute.scss',
})
export class TableColumnsAttribute implements OnInit {
  /** Test ids: `builder-table-columns-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('table-columns');

  property = input.required<PropertyModel>();

  onValueChange = output<PropertyModel>();

  /** `columnsConfig` or `expandedColumnsConfig`: which list of the table this edits. */
  propertyKey = input<string>('columnsConfig');

  /** The table being edited; opening a column needs it. */
  ownerElement = input<unknown>(null);

  columns = signal<ITableColumnConfig[]>([]);

  private elementFocusService = inject(ElementFocusService);

  /** Opens the column's settings, as a click on its header on the canvas does. */
  openColumn(index: number): void {
    const table = this.ownerElement();
    const column = this.columns()[index];
    if (!table || typeof table !== 'object' || !column) {
      return;
    }
    const collection =
      this.propertyKey() === 'expandedColumnsConfig' ? 'expandedColumnsConfig' : 'columnsConfig';
    this.elementFocusService.setFocus(
      createTableColumnFocusPayload(table, column, index, collection),
    );
  }

  constructor() {
    effect(() => {
      this.loadColumns();
    });
  }

  ngOnInit(): void {
    this.loadColumns();
  }

  addColumn(): void {
    const nextIndex = this.columns().length + 1;
    const next = [
      ...this.columns(),
      {
        id: createUuid(),
        key: `column${nextIndex}`,
        label: `Col ${nextIndex}`,
        showHeaderLabel: true,
        mobileLabel: '',
        type: 'text',
        elementType: '',
        element: {},
        formatLocale: '',
        dateFormatPattern: '',
        dateIncludeSeconds: false,
        numberMinFractionDigits: '',
        numberMaxFractionDigits: '',
        numberUseGrouping: true,
        align: 'left',
        sortable: true,
        width: '',
        template: '',
        templateName: '',
        visibleIf: '',
        statusRules: [],
        statusShowIcon: false,
        showInTable: true,
        showInDetails: false,
        detailLabel: '',
        controlActiveIf: '',
        controlEnabledIf: '',
        cellActionsEnabled: false,
        cellActions: [],
        cellActionsDisplayMode: 'dropdown',
        cellActionsPlaceholder: '',
        editable: false,
        editorType: 'auto',
        editorPlaceholder: '',
        editorOptions: [],
        editorOptionLabelKey: 'label',
        editorOptionValueKey: 'value',
        filterControlType: 'auto',
        filterOptionsSourceType: 'static',
        filterOptions: [],
        filterOptionsPath: '',
        filterOptionsJson: '',
        filterOptionsDataSourceName: '',
        filterOptionsDataSourceItemsPath: '',
        filterOptionLabelKey: 'label',
        filterOptionValueKey: 'value',
        filterMultiValueDelimiter: '|',
        filterToggleTrueValue: 'true',
        filterToggleFalseValue: 'false',
      } as ITableColumnConfig,
    ];
    this.columns.set(next);
    this.emitChanges();
  }

  removeColumn(index: number): void {
    const next = [...this.columns()];
    next.splice(index, 1);
    this.columns.set(next);
    this.emitChanges();
  }

  onDrop(event: CdkDragDrop<ITableColumnConfig[]>): void {
    const next = [...this.columns()];
    moveItemInArray(next, event.previousIndex, event.currentIndex);
    this.columns.set(next);
    this.emitChanges();
  }

  private loadColumns(): void {
    const list = Array.isArray(this.property().value) ? this.property().value : [];
    this.columns.set(
      list.map((column: ITableColumnConfig) => ({
        id: column.id || createUuid(),
        key: String(column.key ?? ''),
        label: String(column.label ?? ''),
        showHeaderLabel:
          column.showHeaderLabel === undefined || column.showHeaderLabel === null
            ? true
            : Boolean(column.showHeaderLabel),
        mobileLabel: String(column.mobileLabel ?? ''),
        type: column.type ?? 'text',
        formatLocale: String(column.formatLocale ?? ''),
        dateFormatPattern: String(column.dateFormatPattern ?? ''),
        dateIncludeSeconds: Boolean(column.dateIncludeSeconds),
        numberMinFractionDigits: column.numberMinFractionDigits ?? '',
        numberMaxFractionDigits: column.numberMaxFractionDigits ?? '',
        numberUseGrouping:
          column.numberUseGrouping === undefined || column.numberUseGrouping === null
            ? true
            : Boolean(column.numberUseGrouping),
        align: column.align ?? 'left',
        sortable: column.sortable ?? false,
        width: String(column.width ?? ''),
        template: String(column.template ?? ''),
        templateName: String(column.templateName ?? ''),
        visibleIf: String(column.visibleIf ?? ''),
        elementType: String(column.elementType ?? '').trim(),
        element:
          column.element && typeof column.element === 'object' && !Array.isArray(column.element)
            ? { ...column.element }
            : {},
        statusRules: Array.isArray(column.statusRules) ? [...column.statusRules] : [],
        statusShowIcon: Boolean(column.statusShowIcon),
        showInTable:
          column.showInTable === undefined || column.showInTable === null
            ? true
            : Boolean(column.showInTable),
        showInDetails: Boolean(column.showInDetails),
        detailLabel: String(column.detailLabel ?? ''),
        controlActiveIf: String(column.controlActiveIf ?? ''),
        controlEnabledIf: String(column.controlEnabledIf ?? ''),
        cellActionsEnabled: Boolean(column.cellActionsEnabled),
        cellActions: Array.isArray(column.cellActions) ? [...column.cellActions] : [],
        cellActionsDisplayMode: this.normalizeCellActionsDisplayMode(column.cellActionsDisplayMode),
        cellActionsPlaceholder: String(column.cellActionsPlaceholder ?? ''),
        editable: Boolean(column.editable),
        editorType: this.normalizeInlineEditorType(column.editorType),
        editorPlaceholder: String(column.editorPlaceholder ?? ''),
        editorOptions: Array.isArray(column.editorOptions) ? [...column.editorOptions] : [],
        editorOptionLabelKey: String(column.editorOptionLabelKey ?? 'label'),
        editorOptionValueKey: String(column.editorOptionValueKey ?? 'value'),
        filterControlType: this.normalizeFilterControlType(column.filterControlType),
        filterOptionsSourceType: this.normalizeFilterOptionsSourceType(
          column.filterOptionsSourceType,
          column.filterOptionsDataSourceName,
        ),
        filterOptions: Array.isArray(column.filterOptions)
          ? [...column.filterOptions]
          : this.parseFilterOptionsJson(String(column.filterOptionsJson ?? '')),
        filterOptionsPath: String(column.filterOptionsPath ?? ''),
        filterOptionsJson: String(column.filterOptionsJson ?? ''),
        filterOptionsDataSourceName: String(column.filterOptionsDataSourceName ?? ''),
        filterOptionsDataSourceItemsPath: String(column.filterOptionsDataSourceItemsPath ?? ''),
        filterOptionLabelKey: String(column.filterOptionLabelKey ?? 'label'),
        filterOptionValueKey: String(column.filterOptionValueKey ?? 'value'),
        filterMultiValueDelimiter: String(column.filterMultiValueDelimiter ?? '|'),
        filterToggleTrueValue: String(column.filterToggleTrueValue ?? 'true'),
        filterToggleFalseValue: String(column.filterToggleFalseValue ?? 'false'),
      })),
    );
  }

  private emitChanges(): void {
    this.property().value = [...this.columns()];
    this.onValueChange.emit(this.property());
  }

  getColumnDisplayName(column: ITableColumnConfig, index: number): string {
    const label = String(column?.label ?? '').trim();
    const key = String(column?.key ?? '').trim();
    if (label && key) {
      return `${label} (${key})`;
    }
    if (label) {
      return label;
    }
    if (key) {
      return key;
    }
    return `Column ${index + 1}`;
  }

  private normalizeFilterControlType(
    value: unknown,
  ):
    | 'auto'
    | 'text'
    | 'number'
    | 'date'
    | 'dateTime'
    | 'boolean'
    | 'select'
    | 'multiSelect'
    | 'checkbox'
    | 'toggle' {
    const normalized = String(value ?? 'auto')
      .trim()
      .toLowerCase();
    if (normalized === 'text') return 'text';
    if (normalized === 'number') return 'number';
    if (normalized === 'date') return 'date';
    if (normalized === 'datetime' || normalized === 'date-time') return 'dateTime';
    if (normalized === 'boolean') return 'boolean';
    if (normalized === 'select') return 'select';
    if (normalized === 'multiselect' || normalized === 'multi-select') return 'multiSelect';
    if (normalized === 'checkbox') return 'checkbox';
    if (normalized === 'toggle' || normalized === 'togglebutton' || normalized === 'toggle-button')
      return 'toggle';
    return 'auto';
  }

  private normalizeCellActionsDisplayMode(value: unknown): 'dropdown' | 'iconButtons' | 'buttons' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'iconbuttons' || normalized === 'icon-buttons') {
      return 'iconButtons';
    }
    if (normalized === 'buttons') {
      return 'buttons';
    }
    return 'dropdown';
  }

  private normalizeInlineEditorType(
    value: unknown,
  ): 'auto' | 'text' | 'number' | 'date' | 'textarea' | 'checkbox' | 'toggle' | 'select' {
    const normalized = String(value ?? 'auto')
      .trim()
      .toLowerCase();
    if (normalized === 'text') return 'text';
    if (normalized === 'number') return 'number';
    if (normalized === 'date') return 'date';
    if (normalized === 'textarea') return 'textarea';
    if (normalized === 'checkbox') return 'checkbox';
    if (normalized === 'toggle') return 'toggle';
    if (normalized === 'select') return 'select';
    return 'auto';
  }

  private normalizeFilterOptionsSourceType(
    value: unknown,
    dataSourceName?: unknown,
  ): 'static' | 'datasource' {
    const normalized = String(value ?? '')
      .trim()
      .toLowerCase();
    if (normalized === 'datasource') {
      return 'datasource';
    }
    if (normalized === 'static') {
      return 'static';
    }
    return String(dataSourceName ?? '').trim() ? 'datasource' : 'static';
  }

  private parseFilterOptionsJson(value: string): Record<string, unknown>[] {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return [];
    }
    try {
      const parsed = JSON.parse(normalized);
      return Array.isArray(parsed)
        ? parsed
            .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
            .map((entry) => ({ ...(entry as Record<string, unknown>) }))
        : [];
    } catch {
      return [];
    }
  }
}
