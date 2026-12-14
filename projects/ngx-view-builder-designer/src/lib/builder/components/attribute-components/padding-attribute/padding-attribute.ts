import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  effect,
  input,
  OnInit,
  output,
  signal,
  untracked,
  ChangeDetectionStrategy,
} from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { NvbSelect } from '@ngxviewbuilder/runtime';
import { UiTranslatePipe } from '@ngxviewbuilder/runtime';

type Side = 'top' | 'right' | 'bottom' | 'left';

/**
 * Padding and margin: left/right and top/bottom by
 * default, each side behind a toggle, one unit for all. The value is written back in the
 * shortest CSS form (`12px`, `12px 24px` or four values).
 */
@Component({
  selector: 'padding-attribute',
  imports: [NvbSelect, UiTranslatePipe],
  templateUrl: './padding-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './padding-attribute.scss',
})
export class PaddingAttribute implements OnInit {
  /** Test ids: `builder-padding-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('padding');

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  mode = signal<'axis' | 'sides'>('axis');

  unit = signal<string>('px');

  values = signal<Record<Side, string>>({ top: '', right: '', bottom: '', left: '' });

  readonly units = ['px', '%', 'rem'];

  /** CSS order, each with the side its icon draws heavier. */
  readonly sides: { name: Side; key: string; label: string; path: string }[] = [
    { name: 'top', key: 'common.top', label: 'Top', path: 'M2.5 2h9' },
    { name: 'right', key: 'common.right', label: 'Right', path: 'M12 2.5v9' },
    { name: 'bottom', key: 'common.bottom', label: 'Bottom', path: 'M2.5 12h9' },
    { name: 'left', key: 'common.left', label: 'Left', path: 'M2 2.5v9' },
  ];

  /** The property object already parsed into the signals above. */
  private parsedProperty: PropertyModel | null = null;

  constructor() {
    // Same instance, different element: the sidebar keys its rows by property name, so
    // selecting another element swaps this input rather than rebuilding the component.
    effect(() => {
      const property = this.property();
      if (!property) {
        return;
      }
      untracked(() => {
        if (this.parsedProperty === property) {
          return;
        }
        this.parsedProperty = property;
        this.parseFromProperty();
      });
    });
  }

  ngOnInit(): void {
    this.parsedProperty = this.property() ?? null;
    this.parseFromProperty();
  }

  horizontal(): string {
    return this.values().left;
  }

  vertical(): string {
    return this.values().top;
  }

  sideValue(side: Side): string {
    return this.values()[side];
  }

  setAxis(axis: 'horizontal' | 'vertical', event: Event): void {
    const value = this.cleanNumber((event.target as HTMLInputElement).value);
    this.values.update((current) =>
      axis === 'horizontal'
        ? { ...current, left: value, right: value }
        : { ...current, top: value, bottom: value },
    );
    this.emitValue();
  }

  setSide(side: Side, event: Event): void {
    const value = this.cleanNumber((event.target as HTMLInputElement).value);
    this.values.update((current) => ({ ...current, [side]: value }));
    this.emitValue();
  }

  setUnit(event: Event): void {
    this.unit.set(this.normalizeUnit((event.target as HTMLSelectElement).value));
    this.emitValue();
  }

  /** Back to two fields only when that loses nothing: left = right and top = bottom. */
  toggleSides(): void {
    if (this.mode() === 'axis') {
      this.mode.set('sides');
      return;
    }
    const { top, right, bottom, left } = this.values();
    this.values.set({ top, bottom: top, left, right: left });
    if (top !== bottom || left !== right) {
      this.emitValue();
    }
    this.mode.set('axis');
  }

  private emitValue(): void {
    const unit = this.unit();
    const part = (value: string): string => {
      const trimmed = String(value ?? '').trim();
      return trimmed ? `${trimmed}${unit}` : '0';
    };
    const { top, right, bottom, left } = this.values();
    const empty = [top, right, bottom, left].every((value) => !String(value ?? '').trim());
    let css: string;
    if (empty) {
      css = '';
    } else if (top === bottom && left === right) {
      css = top === left ? part(top) : `${part(top)} ${part(left)}`;
    } else {
      css = [top, right, bottom, left].map(part).join(' ');
    }
    this.property().value = css;
    this.onValueChange.emit(this.property());
  }

  private parseFromProperty(): void {
    const raw = String(this.property()?.value ?? '').trim();
    const tokens = raw ? raw.split(/\s+/).filter(Boolean) : [];
    const [top, right, bottom, left] = this.expandTokens(tokens);
    const parts = [top, right, bottom, left].map((token) => this.parsePart(token));
    const unit = parts.find((part) => part.value !== '')?.unit ?? 'px';
    this.unit.set(unit);
    this.values.set({
      top: parts[0].value,
      right: parts[1].value,
      bottom: parts[2].value,
      left: parts[3].value,
    });
    this.mode.set(parts[0].value === parts[2].value && parts[1].value === parts[3].value ? 'axis' : 'sides');
  }

  private expandTokens(tokens: string[]): [string, string, string, string] {
    if (tokens.length === 0) {
      return ['', '', '', ''];
    }
    if (tokens.length >= 4) {
      return [tokens[0], tokens[1], tokens[2], tokens[3]];
    }
    if (tokens.length === 3) {
      return [tokens[0], tokens[1], tokens[2], tokens[1]];
    }
    if (tokens.length === 2) {
      return [tokens[0], tokens[1], tokens[0], tokens[1]];
    }
    return [tokens[0], tokens[0], tokens[0], tokens[0]];
  }

  private parsePart(raw: string | undefined): { value: string; unit: string } {
    const normalized = String(raw ?? '').trim();
    if (normalized === '0') {
      // How an untouched side is written; shown as an empty field with a 0 placeholder.
      return { value: '', unit: 'px' };
    }
    const match = normalized.match(/^(-?\d+(?:\.\d+)?)(px|%|rem)?$/);
    return match ? { value: match[1], unit: match[2] ?? 'px' } : { value: '', unit: 'px' };
  }

  /** "012" or "12.50" typed into a field becomes 12 / 12.5; an empty field stays empty. */
  private cleanNumber(raw: unknown): string {
    const text = String(raw ?? '').trim();
    if (!text) {
      return '';
    }
    const parsed = Number(text);
    return Number.isFinite(parsed) ? String(parsed) : '';
  }

  private normalizeUnit(unit: unknown): string {
    const normalized = String(unit ?? '').trim();
    return this.units.includes(normalized) ? normalized : 'px';
  }
}
