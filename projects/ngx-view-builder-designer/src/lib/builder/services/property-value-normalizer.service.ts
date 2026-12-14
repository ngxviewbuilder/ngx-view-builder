import { Injectable } from '@angular/core';
import { ElementTypesEnum } from '@ngxviewbuilder/runtime';

@Injectable({
  providedIn: 'root',
})
export class PropertyValueNormalizerService {
  normalizeForElementType(value: unknown, type: string): unknown {
    const normalizedType = String(type ?? '').trim();

    if (
      normalizedType === ElementTypesEnum.NUMBER ||
      normalizedType === ElementTypesEnum.SLIDER ||
      normalizedType === ElementTypesEnum.PROGRESS_BAR
    ) {
      const raw = Array.isArray(value) ? value[0] : value;
      if (raw === null || raw === undefined || String(raw).trim() === '') {
        return null;
      }

      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : null;
    }

    if (
      normalizedType === ElementTypesEnum.MULTI_SELECT ||
      normalizedType === ElementTypesEnum.CHECKBOX
    ) {
      if (Array.isArray(value)) {
        return [...value];
      }
      if (value === null || value === undefined || String(value).trim() === '') {
        return [];
      }
      return [value];
    }

    if (normalizedType === ElementTypesEnum.SINGLE_CHECKBOX) {
      return this.normalizeBoolean(value, false);
    }

    if (
      normalizedType === ElementTypesEnum.SELECT ||
      normalizedType === ElementTypesEnum.AUTOCOMPLETE ||
      normalizedType === ElementTypesEnum.RADIO ||
      normalizedType === ElementTypesEnum.DATEPICKER
    ) {
      if (Array.isArray(value)) {
        return value.length > 0 ? value[0] : null;
      }
      if (value === null || value === undefined || String(value).trim() === '') {
        return null;
      }
      if (value instanceof Date) {
        return value.toISOString();
      }
      return value;
    }

    if (normalizedType === ElementTypesEnum.SELECT_BUTTON) {
      if (Array.isArray(value)) {
        return [...value];
      }
      if (value === null || value === undefined || String(value).trim() === '') {
        return null;
      }
      return value;
    }

    if (normalizedType === ElementTypesEnum.TOGGLE_SWITCH) {
      return this.normalizeBoolean(value, false);
    }

    if (normalizedType === ElementTypesEnum.TEXT || normalizedType === ElementTypesEnum.TEXTAREA) {
      if (value === null || value === undefined) {
        return null;
      }
      if (Array.isArray(value)) {
        return value.join(', ');
      }
      if (typeof value === 'object') {
        try {
          return JSON.stringify(value);
        } catch {
          return null;
        }
      }
      return String(value);
    }

    return value;
  }

  private normalizeBoolean(value: unknown, defaultValue: boolean): boolean {
    if (typeof value === 'boolean') {
      return value;
    }

    if (Array.isArray(value)) {
      if (value.length === 0) {
        return defaultValue;
      }
      return Boolean(value[0]);
    }

    if (value === null || value === undefined || String(value).trim() === '') {
      return defaultValue;
    }

    const normalized = String(value).trim().toLowerCase();
    if (
      normalized === 'true' ||
      normalized === '1' ||
      normalized === 'yes' ||
      normalized === 'on'
    ) {
      return true;
    }
    if (
      normalized === 'false' ||
      normalized === '0' ||
      normalized === 'no' ||
      normalized === 'off'
    ) {
      return false;
    }

    return Boolean(value);
  }
}
