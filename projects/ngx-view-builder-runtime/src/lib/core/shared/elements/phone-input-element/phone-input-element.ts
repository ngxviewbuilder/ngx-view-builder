import {
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { PhoneInputModel } from '../../models/elements/phone-input.model';
import {
  PHONE_COUNTRY_OPTIONS,
  resolveAllowedPhoneCountries,
  resolvePhoneCountry,
} from '../../datasets/phone-country-options.dataset';
import { NvbSelect } from '../../components/nvb-select/nvb-select';
import { ElementActionService } from '../../services/element-action.service';
import { ElementActionTrigger } from '../../interfaces/element/element-action.interface';
import { EventService } from '../../services/event.service';
import { DynamicTableModel } from '../../models/elements/dynamic-table.model';

import { createElementTestId } from '../../utils/element-test-id';
import { UiTranslatePipe } from '../../pipes/ui-translate.pipe';
@Component({
  selector: 'phone-input-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiTranslatePipe, ElementWrapper, DynamicTextPipe, NvbSelect],
  templateUrl: './phone-input-element.html',
  styleUrl: './phone-input-element.scss',
})
export class PhoneInputElement implements OnInit, OnDestroy {
  model = input.required<PhoneInputModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-phone-input', 'phone-input');
  useCompactStyle = signal<boolean>(false);
  selectedCountryCode = signal<string>('LT');
  allowedCountries = computed(() =>
    resolveAllowedPhoneCountries(this.model()?.allowedCountryCodes),
  );

  maxLength = computed<number>(() => {
    const rawValue = Number(this.model()?.['maxlength']);
    if (!Number.isFinite(rawValue) || rawValue <= 0) {
      return 0;
    }
    return Math.floor(rawValue);
  });

  showMaxLengthCounter = computed<boolean>(() => {
    if (this.maxLength() <= 0) {
      return false;
    }
    const configured = this.model()?.['showMaxLengthCounter'];
    if (configured === undefined || configured === null) {
      return true;
    }
    return Boolean(configured);
  });

  currentLength = computed<number>(() => String(this.resolveNumberValue() ?? '').length);

  private elementActionService = inject(ElementActionService);

  private eventService = inject(EventService);

  private cdr = inject(ChangeDetectorRef);

  private readonly onPropertyChangedHandler = (event: any): void => {
    const dataPath = String(this.model()?.dataPath ?? '').trim();
    if (!dataPath) {
      return;
    }
    const changedPath = String(event?.payload?.elementNameOrPath ?? '').trim();
    if (changedPath !== dataPath) {
      return;
    }
    this.cdr.markForCheck();
  };

  ngOnInit(): void {
    if (this.model()?.parentElement && this.model()?.parentElement instanceof DynamicTableModel) {
      this.useCompactStyle.set(Boolean(this.model()?.parentElement['useCompactStyle']));
    }

    const currentValue = this.model().value as Record<string, unknown> | null;
    const initialCountry = resolvePhoneCountry(
      String(currentValue?.['countryIso'] ?? this.model()?.defaultCountryCode ?? 'LT'),
    );
    this.selectedCountryCode.set(initialCountry.isoCode);
    this.eventService.afterPropertyChanged.add(this.onPropertyChangedHandler);
  }

  ngOnDestroy(): void {
    this.eventService.afterPropertyChanged.remove(this.onPropertyChangedHandler);
  }

  selectedCountryIso(): string {
    const current = String(this.selectedCountryCode() ?? '')
      .trim()
      .toUpperCase();
    const allowed = this.allowedCountries();
    if (allowed.some((country) => country.isoCode === current)) {
      return current;
    }
    return allowed[0]?.isoCode ?? PHONE_COUNTRY_OPTIONS[0].isoCode;
  }

  resolveNumberValue(): string {
    return String((this.model().value as Record<string, unknown> | null)?.['number'] ?? '').trim();
  }

  resolvePlaceholder(): string {
    return String(this.model().placeholder ?? '').trim() || '61234567';
  }

  onCountryChange(event: Event): void {
    if (this.model().disabled || this.model().readOnly) {
      return;
    }
    const nextCountryIso = String((event.target as HTMLSelectElement | null)?.value ?? '').trim();
    this.selectedCountryCode.set(nextCountryIso || this.selectedCountryIso());
    this.model().setValueFromParts(this.selectedCountryIso(), this.resolveNumberValue(), 'change');
    this.runActions('change');
  }

  onInput(event: Event): void {
    this.commitValue(event, 'input');
  }

  onChange(event: Event): void {
    this.commitValue(event, 'change');
  }

  onBlur(event: Event): void {
    this.commitValue(event, 'blur');
  }

  onFocus(event: Event): void {
    this.runActions('focus', event);
  }

  private commitValue(event: Event, trigger: 'input' | 'change' | 'blur'): void {
    if (this.model().disabled || this.model().readOnly) {
      return;
    }
    const target = event.target as HTMLInputElement | null;
    this.model().setValueFromParts(this.selectedCountryIso(), target?.value ?? '', trigger);
    this.runActions(trigger, event);
  }

  private runActions(trigger: ElementActionTrigger, event?: Event): void {
    const currentValue = this.model().value;
    const elementName = String(this.model().name ?? '').trim();
    const runtimeContext: Record<string, unknown> = {
      value: currentValue,
      item: null,
      row: null,
      countryIso: (currentValue as Record<string, unknown> | null)?.['countryIso'] ?? null,
      countryCode: (currentValue as Record<string, unknown> | null)?.['countryCode'] ?? null,
      number: (currentValue as Record<string, unknown> | null)?.['number'] ?? '',
    };
    if (elementName) {
      runtimeContext[elementName] = currentValue;
    }
    void this.elementActionService.runActions(
      this.model(),
      this.model().events ?? [],
      trigger,
      runtimeContext,
    );
  }
}
