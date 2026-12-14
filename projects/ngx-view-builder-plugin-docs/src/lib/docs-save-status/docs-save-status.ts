import { NVB_PLUGIN_ICONS, NvbTranslatePipe } from '@ngxviewbuilder/plugin-shared';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import {
  NvbIcon,
  UiTranslationService,
} from '@ngxviewbuilder/designer';
import { NgxViewBuilderDocsService } from '../docs.service';

/** "Saved to server · 14:32", "Saving…", or what went wrong with a way to try again. */
@Component({
  selector: 'docs-save-status',
  imports: [NvbIcon, NvbTranslatePipe],
  template: `
    @switch (docs.saveState()) {
      @case ('saving') {
        <span class="status" role="status" data-testid="docs-status-saving">{{ 'docs.status.saving' | nvbT }}</span>
      }
      @case ('loading') {
        <span class="status" role="status">{{ 'docs.status.loading' | nvbT }}</span>
      }
      @case ('error') {
        <span class="status status--error" role="alert" [title]="docs.saveError()" data-testid="docs-status-error">
          <nvb-icon name="error" />
          {{ 'docs.status.error' | nvbT }}
          <button type="button" (click)="docs.saveNow()">{{ 'docs.status.retry' | nvbT }}</button>
        </span>
      }
      @case ('saved') {
        <span class="status" role="status" data-testid="docs-status-saved">
          <nvb-icon [svg]="docs.browserOnly ? icons.cloud_off : icons.cloud_done" />
          {{ 'docs.status.savedTo' | nvbT: { storage: docs.storageLabel() } }}{{ time() ? ' · ' + time() : '' }}
        </span>
      }
      @default {
        @if (!docs.browserOnly && docs.docs()) {
          <span class="status">
            <nvb-icon [svg]="icons.cloud_done" />
            {{ 'docs.status.storedOn' | nvbT: { storage: docs.storageLabel() } }}
          </span>
        } @else if (docs.browserOnly) {
          <span class="status" [title]="'docs.status.browserOnlyHint' | nvbT">
            <nvb-icon [svg]="icons.cloud_off" />
            {{ 'docs.status.browserOnly' | nvbT }}
          </span>
        }
      }
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      min-width: 0;
      font-size: 11px;
      color: var(--nvb-color-neutral-500);
    }
    .status {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    nvb-icon {
      flex: 0 0 auto;
      font-size: 14px;
    }
    .status--error {
      color: var(--nvb-color-risk-700, #b42318);
    }
    .status--error button {
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      color: var(--nvb-color-primary-600);
      text-decoration: underline;
      cursor: pointer;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocsSaveStatus {
  readonly docs = inject(NgxViewBuilderDocsService);

  readonly icons = NVB_PLUGIN_ICONS;

  private readonly ui = inject(UiTranslationService);

  readonly time = computed(() => {
    const date = this.docs.lastSavedAt();
    return date ? date.toLocaleTimeString(this.ui.getLanguage() || undefined, { hour: '2-digit', minute: '2-digit' }) : '';
  });
}
