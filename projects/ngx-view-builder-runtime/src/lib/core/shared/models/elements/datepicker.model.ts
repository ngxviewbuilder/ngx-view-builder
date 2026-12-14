import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { DataService } from '../../services/data.service';
import { ElementBaseModel } from '../structure/element-base.model';
import { ValueChangeTrigger } from '../../interfaces/event.interface';
import { DatePickerMode } from './datepicker.types';

export type { DatePickerMode } from './datepicker.types';

export class DatePickerModel extends ElementBaseModel {
  pickerMode: DatePickerMode = 'date';

  includeSeconds = false;

  format?: string;

  customFormat?: string;

  minValue?: string;

  maxValue?: string;

  @IgnoreInJson()
  dataService: DataService;

  // Wired by the rendering component so Min/Max can be an expression
  // (today(), addDays(today(), 14), {field}) and not just a literal date.
  @IgnoreInJson()
  boundExpressionEvaluator?: (expression: string) => unknown;

  constructor(data: Partial<DatePickerModel>, dataService?: DataService) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.dataService = dataService;
  }

  @IgnoreInJson()
  resolveBoundDate(raw: unknown): Date | null {
    const text = String(raw ?? '').trim();
    if (!text) {
      return null;
    }
    const direct = this.parseValue(text);
    if (direct) {
      return direct;
    }
    if (!this.boundExpressionEvaluator || !/[({]/.test(text)) {
      return null;
    }
    return this.coerceEvaluatedDate(this.boundExpressionEvaluator(text));
  }

  private coerceEvaluatedDate(value: unknown): Date | null {
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      const fromNumber = new Date(value);
      return Number.isNaN(fromNumber.getTime()) ? null : fromNumber;
    }
    const text = String(value ?? '').trim();
    if (!text) {
      return null;
    }
    const parsed = this.parseValue(text);
    if (parsed) {
      return parsed;
    }
    const native = new Date(text);
    return Number.isNaN(native.getTime()) ? null : native;
  }

  @IgnoreInJson()
  setValue(event: Event, trigger: ValueChangeTrigger = 'change'): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const input = event.target as HTMLInputElement | null;
    const rawValue = String(input?.value ?? '').trim();
    if (!rawValue) {
      this.setValueFromString(null, trigger);
      return;
    }
    const formattedValue = this.fromNativeInputValue(rawValue);
    this.setValueFromString(formattedValue, trigger);
  }

  @IgnoreInJson()
  setValueFromString(rawValue: string | null, trigger: ValueChangeTrigger = 'change'): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const normalized = String(rawValue ?? '').trim();
    if (!normalized) {
      const oldValue = this.value;
      this.value = null;
      this.dataService.onClearValue.fire({
        dataPath: this.dataPath,
        sender: this,
        oldValue,
        trigger,
      });
      return;
    }
    this.dataService.onValueChanging.fire({
      dataPath: this.dataPath,
      newValue: normalized,
      oldValue: this.value,
      sender: this,
      trigger,
    });
    this.value = normalized;
  }

  @IgnoreInJson()
  setValueFromDate(date: Date | null, trigger: ValueChangeTrigger = 'change'): void {
    if (!date) {
      this.setValueFromString(null, trigger);
      return;
    }
    this.setValueFromString(this.formatDateForOutput(date), trigger);
  }

  @IgnoreInJson()
  formatDateForOutput(date: Date): string {
    const mode = this.normalizeMode(this.pickerMode);
    const outputFormat = this.resolveOutputFormat(mode, this.includeSeconds);
    return this.formatDate(date, outputFormat);
  }

  @IgnoreInJson()
  toDisplayValue(value: unknown): string {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return '';
    }
    const parsed = this.parseValue(raw);
    if (!parsed) {
      return raw;
    }
    const mode = this.normalizeMode(this.pickerMode);
    const displayFormat = this.resolveDisplayFormat(mode, this.includeSeconds);
    return this.formatDate(parsed, displayFormat);
  }

  @IgnoreInJson()
  parseValue(value: unknown): Date | null {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return null;
    }
    const mode = this.normalizeMode(this.pickerMode);
    const nativeFormat = this.resolveNativeFormat(mode, this.includeSeconds);
    const outputFormat = this.resolveOutputFormat(mode, this.includeSeconds);
    const displayFormat = this.resolveDisplayFormat(mode, this.includeSeconds);
    const formats = Array.from(
      new Set([
        outputFormat,
        displayFormat,
        nativeFormat,
        'YYYY-MM-DDTHH:mm:ss',
        'YYYY-MM-DDTHH:mm',
        'YYYY-MM-DD HH:mm:ss',
        'YYYY-MM-DD HH:mm',
        'YYYY-MM-DD',
        'HH:mm:ss',
        'HH:mm',
      ]),
    );
    for (const format of formats) {
      const parsed = this.parseByFormat(raw, format);
      if (parsed) {
        return parsed;
      }
    }
    return null;
  }

  @IgnoreInJson()
  isWithinRange(date: Date): boolean {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
      return false;
    }
    const mode = this.normalizeMode(this.pickerMode);
    const minDate = this.resolveBoundDate(this.minValue);
    const maxDate = this.resolveBoundDate(this.maxValue);
    if (mode === 'time') {
      const valueSeconds = this.toSeconds(date);
      if (minDate && valueSeconds < this.toSeconds(minDate)) {
        return false;
      }
      if (maxDate && valueSeconds > this.toSeconds(maxDate)) {
        return false;
      }
      return true;
    }
    if (minDate && date.getTime() < minDate.getTime()) {
      return false;
    }
    if (maxDate && date.getTime() > maxDate.getTime()) {
      return false;
    }
    return true;
  }

  toNativeInputValue(value: unknown): string {
    const raw = String(value ?? '').trim();
    if (!raw) {
      return '';
    }
    const parsedDate = this.parseValue(raw);
    if (!parsedDate) {
      return raw;
    }
    const mode = this.normalizeMode(this.pickerMode);
    const nativeFormat = this.resolveNativeFormat(mode, this.includeSeconds);
    return this.formatDate(parsedDate, nativeFormat);
  }

  fromNativeInputValue(value: string): string {
    const mode = this.normalizeMode(this.pickerMode);
    const nativeFormat = this.resolveNativeFormat(mode, this.includeSeconds);
    const outputFormat = this.resolveOutputFormat(mode, this.includeSeconds);
    const parsedDate = this.parseByFormat(value, nativeFormat);
    if (!parsedDate) {
      return value;
    }
    return this.formatDate(parsedDate, outputFormat);
  }

  resolveOutputFormat(mode: DatePickerMode, includeSeconds: boolean): string {
    const configured = this.resolveConfiguredOutputFormat();
    if (configured) {
      return configured;
    }
    return this.resolveNativeFormat(mode, includeSeconds);
  }

  resolveDisplayFormat(mode: DatePickerMode, includeSeconds: boolean): string {
    const configured = this.resolveConfiguredOutputFormat();
    if (configured) {
      return configured;
    }
    if (mode === 'datetime') {
      return includeSeconds ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD HH:mm';
    }
    return this.resolveNativeFormat(mode, includeSeconds);
  }

  resolveNativeFormat(mode: DatePickerMode, includeSeconds: boolean): string {
    if (mode === 'time') {
      return includeSeconds ? 'HH:mm:ss' : 'HH:mm';
    }
    if (mode === 'datetime') {
      return includeSeconds ? 'YYYY-MM-DDTHH:mm:ss' : 'YYYY-MM-DDTHH:mm';
    }
    return 'YYYY-MM-DD';
  }

  hasOutputFormatOverride(): boolean {
    return Boolean(this.resolveConfiguredOutputFormat());
  }

  normalizeMode(rawMode: unknown): DatePickerMode {
    const mode = String(rawMode ?? 'date')
      .trim()
      .toLowerCase();
    if (mode === 'time') {
      return 'time';
    }
    if (mode === 'datetime') {
      return 'datetime';
    }
    return 'date';
  }

  private toSeconds(date: Date): number {
    return date.getHours() * 3600 + date.getMinutes() * 60 + date.getSeconds();
  }

  private formatDate(date: Date, format: string): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return String(format ?? '')
      .replaceAll('YYYY', String(year))
      .replaceAll('MM', month)
      .replaceAll('DD', day)
      .replaceAll('HH', hours)
      .replaceAll('mm', minutes)
      .replaceAll('ss', seconds);
  }

  private resolveConfiguredOutputFormat(): string {
    const configured = String(this.format ?? '').trim();
    if (!configured) {
      return '';
    }
    if (configured === 'custom') {
      return String(this.customFormat ?? '').trim();
    }
    return configured;
  }

  private parseByFormat(value: string, format: string): Date | null {
    const normalizedValue = String(value ?? '').trim();
    const normalizedFormat = String(format ?? '').trim();
    if (!normalizedValue || !normalizedFormat) {
      return null;
    }
    const tokenRegex = /(YYYY|MM|DD|HH|mm|ss)/g;
    const tokens: string[] = [];
    const escapedFormat = normalizedFormat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regexPattern = escapedFormat.replace(tokenRegex, (token) => {
      tokens.push(token);
      if (token === 'YYYY') {
        return '(\\d{4})';
      }
      return '(\\d{1,2})';
    });
    const regex = new RegExp(`^${regexPattern}$`);
    const match = regex.exec(normalizedValue);
    if (!match) {
      return null;
    }
    const tokenValues = new Map<string, number>();
    tokens.forEach((token, index) => {
      const rawTokenValue = Number(match[index + 1]);
      tokenValues.set(token, Number.isFinite(rawTokenValue) ? rawTokenValue : 0);
    });
    const year = tokenValues.get('YYYY') ?? 1970;
    const month = (tokenValues.get('MM') ?? 1) - 1;
    const day = tokenValues.get('DD') ?? 1;
    const hours = tokenValues.get('HH') ?? 0;
    const minutes = tokenValues.get('mm') ?? 0;
    const seconds = tokenValues.get('ss') ?? 0;
    const date = new Date(year, month, day, hours, minutes, seconds);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    if (tokenValues.has('YYYY') && date.getFullYear() !== year) {
      return null;
    }
    if (tokenValues.has('MM') && date.getMonth() !== month) {
      return null;
    }
    if (tokenValues.has('DD') && date.getDate() !== day) {
      return null;
    }
    if (tokenValues.has('HH') && date.getHours() !== hours) {
      return null;
    }
    if (tokenValues.has('mm') && date.getMinutes() !== minutes) {
      return null;
    }
    if (tokenValues.has('ss') && date.getSeconds() !== seconds) {
      return null;
    }
    return date;
  }
}
