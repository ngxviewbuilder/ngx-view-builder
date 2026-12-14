import { IgnoreInJson } from '../../utils/ignore-in-json.decorator';
import { ValueChangeTrigger } from '../../interfaces/event.interface';
import { DataService } from '../../services/data.service';
import { DatePickerModel } from './datepicker.model';
import { IDateRangeValue } from './date-range.types';

export type { IDateRangeValue } from './date-range.types';

export class DateRangeModel extends DatePickerModel {
  constructor(data?: Partial<DateRangeModel>, dataService?: DataService) {
    super(data, dataService);
    this.pickerMode = 'date';
    this.includeSeconds = false;
  }

  @IgnoreInJson()
  normalizeRangeValue(value: unknown): IDateRangeValue | null {
    const parsedRange = this.parseRangeValue(value);
    if (!parsedRange.dateFrom && !parsedRange.dateTo) {
      return null;
    }
    return {
      dateFrom: parsedRange.dateFrom ? this.formatDateForOutput(parsedRange.dateFrom) : '',
      dateTo: parsedRange.dateTo ? this.formatDateForOutput(parsedRange.dateTo) : '',
    };
  }

  @IgnoreInJson()
  parseRangeValue(value: unknown): { dateFrom: Date | null; dateTo: Date | null } {
    const source = this.resolveRangeSource(value);
    const rawFrom = source?.['dateFrom'] ?? source?.['from'] ?? source?.['start'] ?? null;
    const rawTo = source?.['dateTo'] ?? source?.['to'] ?? source?.['end'] ?? null;
    let dateFrom = this.parseValue(rawFrom);
    let dateTo = this.parseValue(rawTo);
    if (dateFrom) {
      dateFrom = this.normalizeDateOnly(dateFrom);
    }
    if (dateTo) {
      dateTo = this.normalizeDateOnly(dateTo);
    }
    if (dateFrom && dateTo && dateTo.getTime() < dateFrom.getTime()) {
      [dateFrom, dateTo] = [dateTo, dateFrom];
    }
    return { dateFrom, dateTo };
  }

  @IgnoreInJson()
  setRangeValue(range: IDateRangeValue | null, trigger: ValueChangeTrigger = 'change'): void {
    if (
      this.disabled ||
      this.readOnly ||
      Boolean((this as Record<string, unknown>)['__pfInteractionLocked'])
    ) {
      return;
    }
    const normalizedRange = this.normalizeRangeValue(range);
    if (!normalizedRange) {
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
      newValue: normalizedRange,
      oldValue: this.value,
      sender: this,
      trigger,
    });
    this.value = normalizedRange;
  }

  @IgnoreInJson()
  setRangeValueFromDates(
    dateFrom: Date | null,
    dateTo: Date | null,
    trigger: ValueChangeTrigger = 'change',
  ): void {
    if (!dateFrom && !dateTo) {
      this.setRangeValue(null, trigger);
      return;
    }
    const normalizedFrom = dateFrom ? this.normalizeDateOnly(dateFrom) : null;
    const normalizedTo = dateTo ? this.normalizeDateOnly(dateTo) : null;
    if (!normalizedFrom || !normalizedTo) {
      this.setRangeValue(null, trigger);
      return;
    }
    let rangeStart = normalizedFrom;
    let rangeEnd = normalizedTo;
    if (rangeEnd.getTime() < rangeStart.getTime()) {
      [rangeStart, rangeEnd] = [rangeEnd, rangeStart];
    }
    this.setRangeValue(
      {
        dateFrom: this.formatDateForOutput(rangeStart),
        dateTo: this.formatDateForOutput(rangeEnd),
      },
      trigger,
    );
  }

  private resolveRangeSource(value: unknown): Record<string, unknown> | null {
    if (!value) {
      return null;
    }
    if (typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
    if (typeof value === 'string') {
      const normalized = value.trim();
      if (!normalized) {
        return null;
      }
      if (normalized.startsWith('{') && normalized.endsWith('}')) {
        try {
          const parsed = JSON.parse(normalized);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>;
          }
        } catch {}
      }
      const splitByPipe = normalized.split('|').map((part) => part.trim());
      if (splitByPipe.length === 2) {
        return {
          dateFrom: splitByPipe[0],
          dateTo: splitByPipe[1],
        };
      }
    }
    return null;
  }

  private normalizeDateOnly(date: Date): Date {
    const normalized = new Date(date);
    normalized.setHours(0, 0, 0, 0);
    return normalized;
  }
}
