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
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { ElementBaseModel } from '@ngxviewbuilder/runtime';
import { FormsModule } from '@angular/forms';
import { StructureService } from '@ngxviewbuilder/runtime';
import { TextInputModel } from '@ngxviewbuilder/runtime';
import { ElementTypesEnum } from '@ngxviewbuilder/runtime';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { ModelService } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'columns-attribute',
  imports: [NvbSelect, FormsModule, DragDropModule, NvbIcon, UiTranslatePipe],
  templateUrl: './columns-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './columns-attribute.scss',
})
export class ColumnsAttribute implements OnInit {
  /** Test ids: `builder-columns-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('columns');

  columns = signal<ElementBaseModel[]>([]);

  allElementPaths = signal<string[]>([]);

  private structureService = inject(StructureService);

  private modelService = inject(ModelService);

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  readonly availableColumnTypes: Array<{
    value: string;

    labelKey: string;

    fallbackLabel: string;
  }> = [
    {
      value: ElementTypesEnum.TEXT,
      labelKey: 'dynamicTable.col.text',
      fallbackLabel: 'Text input',
    },
    {
      value: ElementTypesEnum.TEXTAREA,
      labelKey: 'dynamicTable.col.textarea',
      fallbackLabel: 'Textarea',
    },
    {
      value: ElementTypesEnum.NUMBER,
      labelKey: 'dynamicTable.col.number',
      fallbackLabel: 'Number input',
    },
    {
      value: ElementTypesEnum.SELECT,
      labelKey: 'dynamicTable.col.select',
      fallbackLabel: 'Select',
    },
    {
      value: ElementTypesEnum.MULTI_SELECT,
      labelKey: 'dynamicTable.col.multiSelect',
      fallbackLabel: 'Multi-select',
    },
    {
      value: ElementTypesEnum.RADIO,
      labelKey: 'dynamicTable.col.radio',
      fallbackLabel: 'Radio',
    },
    {
      value: ElementTypesEnum.CHECKBOX,
      labelKey: 'dynamicTable.col.checkbox',
      fallbackLabel: 'Checkbox',
    },
    {
      value: ElementTypesEnum.DATEPICKER,
      labelKey: 'dynamicTable.col.datepicker',
      fallbackLabel: 'Datepicker',
    },
  ];

  constructor() {
    effect(() => {
      this.loadPlaceholderPaths();
    });
  }

  ngOnInit(): void {
    this.loadColumns();
    this.loadPlaceholderPaths();
  }

  loadColumns(): void {
    const columnsArray = (this.property().value as ElementBaseModel[]) || [];
    this.columns.set([...columnsArray]);
  }

  setValue(columns: ElementBaseModel[]): void {
    this.property().value = columns;
    this.onValueChange.emit(this.property());
  }

  addColumn(): void {
    const currentColumns = [...this.columns()];
    const newColumnName = this.getNextFreeColumnName(currentColumns);
    const parentElement = currentColumns.length > 0 ? currentColumns[0].parentElement : null;
    const newColumn = new TextInputModel({
      name: newColumnName,
      type: ElementTypesEnum.TEXT,
      label: newColumnName,
      parentElement: parentElement,
    });
    currentColumns.push(newColumn);
    this.columns.set(currentColumns);
    this.setValue(currentColumns);
    this.structureService.onElementChanging.fire({
      sender: newColumn as any,
      schemaPath: null,
      key: this.property().type,
      newValue: currentColumns,
      oldValue: this.property().value,
    });
  }

  remove(column: ElementBaseModel): void {
    const currentColumns = this.columns().filter((col) => col.name !== column.name);
    this.columns.set(currentColumns);
    this.setValue(currentColumns);
    this.structureService.onElementChanging.fire({
      sender: column,
      schemaPath: column.schemaPath,
      key: this.property().type,
      newValue: currentColumns,
      oldValue: this.property().value,
    });
  }

  onDrop(event: CdkDragDrop<ElementBaseModel[]>): void {
    const currentColumns = [...this.columns()];
    moveItemInArray(currentColumns, event.previousIndex, event.currentIndex);
    this.columns.set(currentColumns);
    this.setValue(currentColumns);
    this.structureService.onElementChanging.fire({
      sender: currentColumns[event.currentIndex],
      schemaPath: null,
      key: 'columns-reorder',
      newValue: currentColumns,
      oldValue: this.property().value,
    });
  }

  onLabelChange(column: ElementBaseModel): void {
    const currentColumns = [...this.columns()];
    this.setValue(currentColumns);
    this.structureService.onElementChanging.fire({
      sender: column,
      schemaPath: column.schemaPath,
      key: 'label',
      newValue: column.label,
      oldValue: column.label,
    });
  }

  onTypeChange(column: ElementBaseModel): void {
    const currentColumns = [...this.columns()];
    const columnIndex = currentColumns.findIndex((col) => col.name === column.name);
    if (columnIndex < 0) {
      return;
    }
    const previousColumn = currentColumns[columnIndex];
    const convertedColumn = this.modelService.createModel(String(column.type ?? ''), {
      ...previousColumn,
      ...column,
      name: previousColumn.name,
      label: column.label ?? previousColumn.label,
      type: String(column.type ?? previousColumn.type),
      parentElement: previousColumn.parentElement,
    }) as ElementBaseModel;
    if (
      convertedColumn.type === ElementTypesEnum.SELECT ||
      convertedColumn.type === ElementTypesEnum.MULTI_SELECT ||
      convertedColumn.type === ElementTypesEnum.RADIO
    ) {
      const existingOptions = Array.isArray((previousColumn as any).options)
        ? [...((previousColumn as any).options as unknown[])]
        : [];
      (convertedColumn as any).options =
        existingOptions.length > 0
          ? existingOptions
          : [
              { label: 'Option 1', value: '1' },
              { label: 'Option 2', value: '2' },
            ];
    }
    currentColumns[columnIndex] = convertedColumn;
    this.columns.set(currentColumns);
    this.setValue(currentColumns);
    this.structureService.onElementChanging.fire({
      sender: convertedColumn,
      schemaPath: convertedColumn.schemaPath,
      key: 'type',
      newValue: convertedColumn.type,
      oldValue: previousColumn.type,
    });
  }

  private getNextFreeColumnName(columns: ElementBaseModel[]): string {
    const existingNames = columns.map((col) => col.name);
    let counter = 1;
    let newName = `column${counter}`;
    while (existingNames.includes(newName)) {
      counter++;
      newName = `column${counter}`;
    }
    return newName;
  }

  private loadPlaceholderPaths(): void {
    const structureElements = Object.keys(this.structureService.getStructure()?.elements ?? {});
    const previewElements = Object.keys(
      this.structureService.getPreviewStructure()?.elements ?? {},
    );
    const flatMapElements = Object.keys(this.structureService.flatModelMap ?? {});
    const runtimePaths = ['row', 'row.id', 'row.name', 'panel', 'panel.id', 'item', 'item.id'];
    this.allElementPaths.set(
      Array.from(
        new Set([...structureElements, ...previewElements, ...flatMapElements, ...runtimePaths]),
      ).sort(),
    );
  }
}
