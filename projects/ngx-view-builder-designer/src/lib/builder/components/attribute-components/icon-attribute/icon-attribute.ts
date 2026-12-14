import { builderTestId } from '../../../utils/builder-test-id';
import {
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import {
  IconSvgService,
  isInlineSvgIcon,
  NvbIcon,
  PropertyModel,
  UiTranslatePipe,
} from '@ngxviewbuilder/runtime';

/**
 * An icon property: a name typed or picked from the icons the builder can draw (the
 * host's registered ones first), or SVG markup pasted for a one-off icon.
 */
@Component({
  selector: 'icon-attribute',
  imports: [NvbIcon, UiTranslatePipe],
  templateUrl: './icon-attribute.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './icon-attribute.scss',
})
export class IconAttribute {
  /** Test ids: `builder-icon-<part>`; see builderTestId. */
  protected readonly tid = builderTestId('icon');

  private iconSvgService = inject(IconSvgService);

  property = input<PropertyModel>();

  onValueChange = output<PropertyModel>();

  /** Bumped on every write, so the computed values below follow the mutated property. */
  private version = signal(0);

  open = signal(false);

  query = signal('');

  svgDraft = signal('');

  value = computed(() => {
    this.version();
    return String(this.property()?.value ?? '').trim();
  });

  isSvg = computed(() => isInlineSvgIcon(this.value()));

  /** A name nothing draws: the canvas shows a question mark for it. */
  isUnknown = computed(
    () => this.value().length > 0 && !this.iconSvgService.isKnownIcon(this.value()),
  );

  private names = computed(() => this.iconSvgService.listIconNames());

  registered = computed(() => this.filter(this.names().registered));

  builtIn = computed(() => {
    const host = new Set(this.names().registered);
    return this.filter(this.names().builtIn.filter((name) => !host.has(name)));
  });

  toggle(): void {
    this.open.update((open) => !open);
    if (this.open()) {
      this.query.set('');
      this.svgDraft.set(this.isSvg() ? this.value() : '');
    }
  }

  onNameInput(event: Event): void {
    this.write(String((event.target as HTMLInputElement).value ?? ''));
  }

  onQueryInput(event: Event): void {
    this.query.set(String((event.target as HTMLInputElement).value ?? ''));
  }

  onSvgInput(event: Event): void {
    this.svgDraft.set(String((event.target as HTMLTextAreaElement).value ?? ''));
  }

  pick(name: string): void {
    this.write(name);
    this.open.set(false);
  }

  canApplySvg = computed(() => isInlineSvgIcon(this.svgDraft()));

  applySvg(): void {
    if (!this.canApplySvg()) {
      return;
    }
    this.write(this.svgDraft().trim());
    this.open.set(false);
  }

  clear(): void {
    this.write('');
    this.svgDraft.set('');
  }

  private write(value: string): void {
    const property = this.property();
    if (!property) {
      return;
    }
    property.value = value;
    this.version.update((v) => v + 1);
    this.onValueChange.emit(property);
  }

  private filter(names: string[]): string[] {
    const query = this.query().trim().toLowerCase().replace(/\s+/g, '_');
    return query ? names.filter((name) => name.toLowerCase().includes(query)) : names;
  }
}
