import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  effect,
  input,
  OnInit,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { ITableCustomParam } from '@ngxviewbuilder/runtime';
import { NvbIcon } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'table-request-params-attribute',
  imports: [FormsModule, NvbIcon, UiTranslatePipe],
  templateUrl: './table-request-params-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './table-request-params-attribute.scss',
})
export class TableRequestParamsAttribute implements OnInit {
  /** Test ids: `builder-table-request-params-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('table-request-params');

  params = signal<ITableCustomParam[]>([]);

  readonly maxParams = 5;

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  constructor() {
    effect(() => {
      this.loadParams();
    });
  }

  ngOnInit(): void {
    this.loadParams();
  }

  loadParams(): void {
    const rawValue = this.property()?.value;
    const nextParams = Array.isArray(rawValue)
      ? rawValue
          .map((entry) => this.normalizeParam(entry))
          .filter((entry): entry is ITableCustomParam => entry !== null)
          .slice(0, this.maxParams)
      : [];
    this.params.set(nextParams);
  }

  addParam(): void {
    if (this.params().length >= this.maxParams) {
      return;
    }
    const nextParams = [...this.params(), { paramName: '', paramValue: '' }];
    this.params.set(nextParams);
    this.setValue(nextParams);
  }

  remove(index: number): void {
    const nextParams = [...this.params()];
    nextParams.splice(index, 1);
    this.params.set(nextParams);
    this.setValue(nextParams);
  }

  onParamsChange(): void {
    const nextParams = this.params()
      .map((entry) => ({
        paramName: String(entry?.paramName ?? ''),
        paramValue: typeof entry?.paramValue === 'string' ? entry.paramValue : entry?.paramValue,
      }))
      .slice(0, this.maxParams);
    this.params.set(nextParams);
    this.setValue(nextParams);
  }

  canAddMore(): boolean {
    return this.params().length < this.maxParams;
  }

  private setValue(params: ITableCustomParam[]): void {
    if (!this.property()) {
      return;
    }
    this.property().value = params;
    this.onValueChange.emit(this.property());
  }

  private normalizeParam(value: unknown): ITableCustomParam | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }
    const source = value as Record<string, unknown>;
    return {
      paramName: String(source['paramName'] ?? source['name'] ?? ''),
      paramValue: source['paramValue'] ?? source['value'] ?? '',
    };
  }
}
