import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  untracked,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CreatorStructureService } from '@ngxviewbuilder/runtime';
import { FormsModule } from '@angular/forms';
import {
  IDataSource,
  IDataSourceParamMapping,
  IElementDataSource,
} from '@ngxviewbuilder/runtime';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { AttributeInputWrapper } from '../attribute-input-wrapper/attribute-input-wrapper';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'source-mapper-attribute',
  imports: [NvbSelect, FormsModule, AttributeInputWrapper, UiTranslatePipe],
  templateUrl: './source-mapper-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './source-mapper-attribute.scss',
})
export class SourceMapperAttribute implements OnInit {
  /** Test ids: `builder-source-mapper-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('source-mapper');

  private creatorStructureService = inject(CreatorStructureService);

  /** Prefix that marks a dropdown entry as a runtime variable rather than a data source. */
  private static readonly VARIABLE_OPTION_PREFIX = '__var:';

  /** Data source the builder generates to feed an element straight from a variable. */
  private static readonly VARIABLE_SOURCE_PREFIX = 'variable_';

  sources = signal<IDataSource[]>([]);

  variableNames = signal<string[]>([]);

  selectedDataSource = signal<IDataSource | null>(null);

  params = signal<IDataSourceParamMapping[]>([]);

  refreshPaths = signal<string[]>([]);

  allElements = signal<string[]>([]);

  newRefreshPath = '';

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  /** The property object this instance has already read, so a re-render does not re-read it. */
  private loadedProperty: PropertyModel | null = null;

  constructor() {
    // The sidebar keys its property rows by property name, so picking another
    // element of the same type swaps the `property` input on this same instance
    // instead of building a new one - `ngOnInit` does not run again. Without
    // this the panel kept showing the previously selected element's source, and
    // the next edit wrote that source onto the element now in focus.
    effect(() => {
      const property = this.property();

      if (!property) {
        return;
      }

      untracked(() => this.loadProperty(property));
    });
  }

  ngOnInit(): void {
    const property = this.property();

    if (!property) {
      this.loadSources();
      this.loadVariables();
      this.loadAllElements();
      return;
    }

    this.loadProperty(property);
  }

  /** Re-reads everything this panel shows for `property`, once per property object. */
  private loadProperty(property: PropertyModel): void {
    if (this.loadedProperty === property) {
      return;
    }

    const isFirstProperty = this.loadedProperty === null;

    this.loadedProperty = property;
    this.selectedDataSource.set(null);
    this.params.set([]);
    this.refreshPaths.set([]);
    this.newRefreshPath = '';
    this.loadSources();
    this.loadVariables();
    this.loadAllElements();

    if (isFirstProperty) {
      this.loadFromProperty();
      return;
    }

    this.syncFromProperty(property);
  }

  /**
   * Reads a swapped-in property into this panel's signals, and writes nothing.
   *
   * `loadFromProperty` normalises the value and emits it back, which is right
   * when the panel opens but not when the sidebar simply points it at another
   * element: that emit would write this panel onto the element now in focus,
   * rebuild the property list, hand the effect a fresh property object and
   * re-enter here - an NG0103 infinite change detection loop. The value is
   * normalised on the first real edit instead, where `getOrCreateValue`
   * already does it.
   */
  private syncFromProperty(property: PropertyModel): void {
    const value =
      property.value && typeof property.value === 'object'
        ? (property.value as IElementDataSource)
        : null;

    if (!value) {
      return;
    }

    const selected = this.resolveSelectedSource(value);
    const storedParams = this.normalizeParams(value.params);

    this.selectedDataSource.set(selected);
    this.refreshPaths.set(this.normalizeRefreshPaths(value.refreshPaths));
    this.params.set(selected ? this.buildParamsForSource(selected, storedParams) : storedParams);
  }

  /**
   * Value the dropdown shows: a generated variable source is presented as the
   * variable it reads, not as the source the builder created behind it.
   */
  selectedSourceOption(): string {
    const selectedName = this.selectedDataSource()?.name ?? '';
    const variableName = this.resolveVariableNameFromSourceName(selectedName);
    return variableName
      ? `${SourceMapperAttribute.VARIABLE_OPTION_PREFIX}${variableName}`
      : selectedName;
  }

  variableOptionValue(variableName: string): string {
    return `${SourceMapperAttribute.VARIABLE_OPTION_PREFIX}${variableName}`;
  }

  /** Generated variable sources are listed under "Variables", not twice. */
  isGeneratedVariableSource(source: IDataSource): boolean {
    return this.resolveVariableNameFromSourceName(String(source?.name ?? '')).length > 0;
  }

  onSourceChange(selectedOption: string): void {
    if (!this.property()) return;
    const sourceName = this.resolveSourceNameForOption(selectedOption);
    const selected = this.sources().find((source) => source.name === sourceName) ?? null;
    this.selectedDataSource.set(selected);
    const value = this.getOrCreateValue();
    if (!value) return;
    if (!selected) {
      value.name = '';
      value.source = undefined;
      value.params = [];
      this.params.set([]);
      this.emitValueChange();
      return;
    }
    value.name = selected.name;
    value.source = selected;
    this.syncParamsWithSource(selected);
  }

  onUseForChange(value: 'option' | 'value'): void {
    if (value !== 'option' && value !== 'value') return;
    const mappedValue = this.getOrCreateValue();
    if (!mappedValue) return;
    mappedValue.useFor = value;
    this.emitValueChange();
  }

  onOptionFieldChange(field: 'optionValue' | 'optionLabel', value: string): void {
    const mappedValue = this.getOrCreateValue();
    if (!mappedValue) return;
    mappedValue[field] = String(value ?? '');
    this.emitValueChange();
  }

  showOptionMappingFields(): boolean {
    return (
      String(this.property()?.value?.useFor ?? 'option')
        .trim()
        .toLowerCase() === 'option'
    );
  }

  onRefreshOnChangeChange(refreshOnChange: boolean): void {
    const mappedValue = this.getOrCreateValue();
    if (!mappedValue) return;
    mappedValue.refreshOnChange = refreshOnChange;
    this.emitValueChange();
  }

  addRefreshPath(path?: string): void {
    const mappedValue = this.getOrCreateValue();
    if (!mappedValue) return;
    const candidate = String(path ?? this.newRefreshPath ?? '').trim();
    if (!candidate) {
      this.newRefreshPath = '';
      return;
    }
    const normalized = this.normalizeRefreshPaths([candidate, ...this.refreshPaths()]);
    this.refreshPaths.set(normalized);
    mappedValue.refreshPaths = [...normalized];
    this.newRefreshPath = '';
    this.emitValueChange();
  }

  removeRefreshPath(index: number): void {
    const mappedValue = this.getOrCreateValue();
    if (!mappedValue) return;
    const next = [...this.refreshPaths()];
    next.splice(index, 1);
    const normalized = this.normalizeRefreshPaths(next);
    this.refreshPaths.set(normalized);
    mappedValue.refreshPaths = [...normalized];
    this.emitValueChange();
  }

  onRefreshPathChange(index: number, value: string): void {
    const mappedValue = this.getOrCreateValue();
    if (!mappedValue) return;
    const next = [...this.refreshPaths()];
    if (index < 0 || index >= next.length) {
      return;
    }
    next[index] = String(value ?? '');
    const normalized = this.normalizeRefreshPaths(next);
    this.refreshPaths.set(normalized);
    mappedValue.refreshPaths = [...normalized];
    this.emitValueChange();
  }

  applyAutoRefreshPaths(): void {
    const mappedValue = this.getOrCreateValue();
    const source = this.selectedDataSource();
    if (!mappedValue || !source) return;
    const autoPaths = new Set<string>(this.refreshPaths());
    const sourceType = String(source.type ?? '').toLowerCase();
    if (sourceType === 'local') {
      const localMode = String(source.params?.['localMode'] ?? 'json').toLowerCase();
      if (localMode === 'datapath') {
        const dataPath = String(source.params?.['dataPath'] ?? '').trim();
        if (dataPath) {
          autoPaths.add(dataPath);
        }
      }
    }
    if (['rest', 'websocket', 'sse'].includes(sourceType)) {
      const paramMappings = Array.isArray(mappedValue.params) ? mappedValue.params : [];
      paramMappings.forEach((param) => {
        if (param?.isPlainValue) {
          return;
        }
        const value = String(param?.value ?? '').trim();
        if (value) {
          autoPaths.add(value);
        }
      });
    }
    const normalized = this.normalizeRefreshPaths(Array.from(autoPaths));
    this.refreshPaths.set(normalized);
    mappedValue.refreshPaths = [...normalized];
    this.emitValueChange();
  }

  onParamValueChange(index: number, value: string): void {
    this.params.update((current) => {
      const next = [...current];
      if (!next[index]) return next;
      next[index] = {
        ...next[index],
        value,
      };
      return next;
    });
    this.syncValueParams();
  }

  onParamPlainValueChange(index: number, isPlainValue: boolean): void {
    this.params.update((current) => {
      const next = [...current];
      if (!next[index]) return next;
      next[index] = {
        ...next[index],
        isPlainValue,
      };
      return next;
    });
    this.syncValueParams();
  }

  extractParamsFromUrl(url: string): string[] {
    const regex = /\{([^}]+)\}/g;
    return Array.from(url.matchAll(regex), (match) => match[1]);
  }

  showRefreshToggle(source: IDataSource): boolean {
    if (!source) return false;
    const sourceType = String(source.type ?? '').toLowerCase();
    if (['rest', 'websocket', 'sse'].includes(sourceType)) {
      return true;
    }
    if (sourceType === 'local') {
      const localMode = String(source.params?.['localMode'] ?? 'json').toLowerCase();
      return localMode === 'datapath';
    }
    return false;
  }

  private loadSources(): void {
    const structure = this.creatorStructureService.getStructure();
    this.sources.set([...(structure?.dataSources ?? [])]);
  }

  private loadVariables(): void {
    const settings = this.creatorStructureService.getStructure()?.settings as
      | { variables?: { name?: unknown }[] }
      | undefined;
    const variables = Array.isArray(settings?.variables) ? settings.variables : [];
    const names = variables
      .map((variable) => String(variable?.name ?? '').trim())
      .filter((name, index, list) => Boolean(name) && list.indexOf(name) === index);
    this.variableNames.set(names.sort());
  }

  /**
   * Picking a variable binds the element through a generated local data source that
   * reads `__variables.<name>`. Everything downstream - loading, refresh-on-change,
   * the per-element "use as option/value" mapping - is the path a data source
   * already takes, so no element has to learn what a variable is.
   */
  private resolveSourceNameForOption(selectedOption: string): string {
    const normalized = String(selectedOption ?? '').trim();
    if (!normalized.startsWith(SourceMapperAttribute.VARIABLE_OPTION_PREFIX)) {
      return normalized;
    }
    const variableName = normalized.slice(SourceMapperAttribute.VARIABLE_OPTION_PREFIX.length);
    return this.ensureVariableDataSource(variableName);
  }

  private resolveVariableNameFromSourceName(sourceName: string): string {
    const normalized = String(sourceName ?? '').trim();
    if (!normalized.startsWith(SourceMapperAttribute.VARIABLE_SOURCE_PREFIX)) {
      return '';
    }
    const variableName = normalized.slice(SourceMapperAttribute.VARIABLE_SOURCE_PREFIX.length);
    return this.variableNames().includes(variableName) ? variableName : '';
  }

  private ensureVariableDataSource(variableName: string): string {
    const normalizedName = String(variableName ?? '').trim();
    if (!normalizedName) {
      return '';
    }
    const sourceName = `${SourceMapperAttribute.VARIABLE_SOURCE_PREFIX}${normalizedName}`;
    const structure = this.creatorStructureService.getStructure();
    if (!structure) {
      return '';
    }
    if (!Array.isArray(structure.dataSources)) {
      structure.dataSources = [];
    }
    const existing = structure.dataSources.find((source) => source?.name === sourceName);
    if (!existing) {
      structure.dataSources.push({
        name: sourceName,
        title: `Variable: ${normalizedName}`,
        type: 'local',
        params: {
          localMode: 'datapath',
          dataPath: `__variables.${normalizedName}`,
        },
      } as IDataSource);
    }
    this.loadSources();
    return sourceName;
  }

  private loadAllElements(): void {
    const topLevelElements = Object.keys(
      this.creatorStructureService.getStructure()?.elements ?? {},
    );
    const flatMapElements = Object.keys(this.creatorStructureService.flatModelMap ?? {});
    this.allElements.set(Array.from(new Set([...topLevelElements, ...flatMapElements])).sort());
  }

  private loadFromProperty(): void {
    const value = this.getOrCreateValue();
    if (!value) return;
    const selected = this.resolveSelectedSource(value);
    this.selectedDataSource.set(selected);
    if (!selected) {
      this.params.set(this.normalizeParams(value.params));
      this.refreshPaths.set(this.normalizeRefreshPaths(value.refreshPaths));
      value.refreshPaths = [...this.refreshPaths()];
      value.params = [...this.params()];
      this.emitValueChange();
      return;
    }
    value.name = selected.name;
    value.source = selected;
    this.refreshPaths.set(this.normalizeRefreshPaths(value.refreshPaths));
    value.refreshPaths = [...this.refreshPaths()];
    this.syncParamsWithSource(selected);
  }

  private resolveSelectedSource(value: IElementDataSource): IDataSource | null {
    const selectedByName = this.sources().find((source) => source.name === value.name);
    if (selectedByName) return selectedByName;
    const sourceName = (value.source as IDataSource | undefined)?.name;
    if (!sourceName) return null;
    return this.sources().find((source) => source.name === sourceName) ?? null;
  }

  private syncParamsWithSource(source: IDataSource): void {
    const mappedValue = this.getOrCreateValue();
    if (!mappedValue) return;
    this.params.set(
      this.buildParamsForSource(source, this.normalizeParams(mappedValue.params)),
    );
    this.syncValueParams();
  }

  /**
   * The param rows a source asks for: one per `{placeholder}` in its url and
   * payload, keeping whatever the element already mapped to each name. Pure, so
   * it can also answer for a property this panel is only reading.
   */
  private buildParamsForSource(
    source: IDataSource,
    currentParams: IDataSourceParamMapping[],
  ): IDataSourceParamMapping[] {
    const sourceType = String(source.type ?? 'rest').toLowerCase();
    if (!['rest', 'websocket', 'sse'].includes(sourceType)) {
      return [];
    }
    const url = String(source.params?.['url'] ?? '');
    const payloadTemplate =
      sourceType === 'websocket'
        ? (source.params?.['message'] ?? undefined)
        : (source.params?.['body'] ?? source.params?.['payload'] ?? undefined);
    const codes = Array.from(
      new Set([
        ...this.extractParamsFromUrl(url),
        ...this.extractParamsFromUnknown(payloadTemplate),
      ]),
    );
    const currentByName = new Map(currentParams.map((param) => [param.name, param]));
    return codes.map((name) => {
      const existing = currentByName.get(name);
      return {
        name,
        value: existing?.value ?? '',
        isPlainValue: existing?.isPlainValue ?? false,
      };
    });
  }

  private extractParamsFromUnknown(value: unknown): string[] {
    if (typeof value === 'string') {
      return this.extractParamsFromUrl(value);
    }
    if (Array.isArray(value)) {
      return Array.from(new Set(value.flatMap((item) => this.extractParamsFromUnknown(item))));
    }
    if (value && typeof value === 'object') {
      return Array.from(
        new Set(
          Object.values(value as Record<string, unknown>).flatMap((item) =>
            this.extractParamsFromUnknown(item),
          ),
        ),
      );
    }
    return [];
  }

  private syncValueParams(): void {
    const value = this.getOrCreateValue();
    if (!value) return;
    value.params = [...this.params()];
    this.emitValueChange();
  }

  private getOrCreateValue(): IElementDataSource | null {
    const property = this.property();
    if (!property) {
      return null;
    }
    if (!property.value || typeof property.value !== 'object') {
      property.value = {
        name: '',
        useFor: 'option',
        optionValue: 'value',
        optionLabel: 'label',
        params: [],
      } as IElementDataSource;
    }
    const value = property.value as IElementDataSource;
    if (!value.useFor) {
      value.useFor = 'option';
    }
    if (!value.optionValue) {
      value.optionValue = 'value';
    }
    if (!value.optionLabel) {
      value.optionLabel = 'label';
    }
    if (!Array.isArray(value.params)) {
      value.params = [];
    }
    if (typeof value.refreshOnChange !== 'boolean') {
      value.refreshOnChange = true;
    }
    if (!Array.isArray(value.refreshPaths)) {
      value.refreshPaths = [];
    } else {
      value.refreshPaths = this.normalizeRefreshPaths(value.refreshPaths);
    }
    return value;
  }

  private normalizeParams(rawParams: unknown): IDataSourceParamMapping[] {
    if (!Array.isArray(rawParams)) {
      return [];
    }
    return rawParams
      .map((rawParam) => {
        const param = rawParam as Record<string, unknown>;
        const name = String(param['name'] ?? param['paramCode'] ?? '').trim();
        if (!name) return null;
        return {
          name,
          value: String(param['value'] ?? param['paramValue'] ?? ''),
          isPlainValue: Boolean(param['isPlainValue']),
        } as IDataSourceParamMapping;
      })
      .filter((param): param is IDataSourceParamMapping => param !== null);
  }

  private emitValueChange(): void {
    const property = this.property();
    if (!property) return;
    this.onValueChange.emit(property);
  }

  private normalizeRefreshPaths(rawPaths: unknown): string[] {
    if (!Array.isArray(rawPaths)) {
      return [];
    }
    const unique = new Set<string>();
    rawPaths.forEach((rawPath) => {
      const normalized = String(rawPath ?? '').trim();
      if (!normalized) {
        return;
      }
      unique.add(normalized);
    });
    return Array.from(unique);
  }
}
