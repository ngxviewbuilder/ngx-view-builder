import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  computed,
  DoCheck,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { IStructure } from '@ngxviewbuilder/runtime';
import { TemplateEngineService } from '@ngxviewbuilder/runtime';
import { EventService } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

export interface ITemplateFieldMapChangeEvent {
  propertyKey: string;

  fieldMapKey: string;

  value: Record<string, string>;
}

@Component({
  selector: 'template-name-attribute',
  imports: [NvbSelect, FormsModule, UiTranslatePipe],
  templateUrl: './template-name-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './template-name-attribute.scss',
})
export class TemplateNameAttribute implements DoCheck, OnInit, OnDestroy {
  /** Test ids: `builder-template-name-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('template-name');

  property = input.required<PropertyModel>();

  propertyKey = input<string>('');

  fieldMap = input<Record<string, string> | null>(null);

  onValueChange = output<PropertyModel>();

  fieldMapChange = output<ITemplateFieldMapChangeEvent>();

  templateNames = signal<string[]>([]);

  selectedTemplateName = signal<string>('');

  fieldMapDraft = signal<Record<string, string>>({});

  selectedTemplateSlots = computed<string[]>(() => {
    this.templateNames();
    const selectedName = this.selectedTemplateName() || String(this.property().value ?? '').trim();
    if (!selectedName) {
      return [];
    }
    const structure = this.resolveStructure();
    const template = this.templateEngineService.getTemplateByName(
      selectedName,
      structure as IStructure | null,
    );
    return this.templateEngineService.extractTemplateFieldSlots(String(template?.content ?? ''));
  });

  private structureService = inject(CreatorStructureService);

  private templateEngineService = inject(TemplateEngineService);

  private eventService = inject(EventService);

  private currentProperty: PropertyModel | null = null;

  private readonly onStructureChangedHandler = (): void => {
    this.loadTemplates();
  };

  ngOnInit(): void {
    this.syncCurrentProperty();
    this.loadTemplates();
    this.eventService.afterPropertyChanged.add(this.onStructureChangedHandler);
  }

  ngDoCheck(): void {
    this.syncCurrentProperty();
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onStructureChangedHandler);
  }

  setValue(value: string | null | undefined): void {
    const normalizedValue = String(value ?? '').trim();
    this.selectedTemplateName.set(normalizedValue);
    this.property().value = normalizedValue;
    this.onValueChange.emit(this.property());
  }

  getFieldMapValue(slot: string): string {
    const normalizedSlot = String(slot ?? '').trim();
    if (!normalizedSlot) {
      return '';
    }
    return (
      this.fieldMapDraft()[normalizedSlot] ??
      this.normalizeFieldMap(this.fieldMap())[normalizedSlot] ??
      ''
    );
  }

  setFieldMapValue(slot: string, value: string | null | undefined): void {
    const normalizedSlot = String(slot ?? '').trim();
    if (!normalizedSlot) {
      return;
    }
    const nextFieldMap = this.normalizeFieldMap({
      ...this.normalizeFieldMap(this.fieldMap()),
      ...this.fieldMapDraft(),
      [normalizedSlot]: String(value ?? '').trim(),
    });
    this.fieldMapDraft.set(nextFieldMap);
    const propertyKey = String(this.propertyKey() ?? '').trim();
    this.fieldMapChange.emit({
      propertyKey,
      fieldMapKey: this.resolveFieldMapKey(propertyKey),
      value: nextFieldMap,
    });
  }

  private loadTemplates(): void {
    const structure = this.resolveStructure();
    const names = this.templateEngineService.getTemplateNames(structure as IStructure | null);
    this.templateNames.set(names);
  }

  private syncCurrentProperty(): void {
    const property = this.property();
    if (property === this.currentProperty) {
      return;
    }
    this.currentProperty = property;
    this.selectedTemplateName.set(String(property?.value ?? '').trim());
    this.fieldMapDraft.set(this.normalizeFieldMap(this.fieldMap()));
  }

  private resolveStructure(): IStructure | null {
    return (this.structureService.getStructure() ??
      this.structureService.getPreviewStructure() ??
      null) as IStructure | null;
  }

  private resolveFieldMapKey(propertyKey: string): string {
    const normalizedKey = String(propertyKey ?? '').trim();
    if (!normalizedKey) {
      return 'templateFieldMap';
    }
    if (normalizedKey.endsWith('TemplateName')) {
      return `${normalizedKey.slice(0, -4)}FieldMap`;
    }
    if (normalizedKey.endsWith('Name')) {
      return `${normalizedKey.slice(0, -4)}FieldMap`;
    }
    return `${normalizedKey}FieldMap`;
  }

  private normalizeFieldMap(value: unknown): Record<string, string> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }
    return Object.entries(value as Record<string, unknown>).reduce<Record<string, string>>(
      (acc, [slot, path]) => {
        const normalizedSlot = String(slot ?? '').trim();
        const normalizedPath = String(path ?? '').trim();
        if (normalizedSlot && normalizedPath) {
          acc[normalizedSlot] = normalizedPath;
        }
        return acc;
      },
      {},
    );
  }
}
