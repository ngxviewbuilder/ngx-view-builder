import {
  Component,
  ElementRef,
  input,
  output,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NvbIcon } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'builder-search-input',
  imports: [NvbIcon],
  templateUrl: './builder-search-input.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './builder-search-input.scss',
})
export class BuilderSearchInput {
  value = input<string>('');
  placeholder = input<string>('');
  ariaLabel = input<string>('');
  testId = input<string>('');
  clearAriaLabel = input<string>('Clear search');
  showSearchIcon = input<boolean>(true);

  valueChanged = output<string>();
  cleared = output<void>();

  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('inputElement');

  onInput(event: Event): void {
    const target = event?.target as HTMLInputElement | null;
    this.valueChanged.emit(String(target?.value ?? ''));
  }

  clear(): void {
    this.valueChanged.emit('');
    this.cleared.emit();
    this.inputRef()?.nativeElement.focus();
  }
}
