import { NgStyle, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, TemplateRef } from '@angular/core';
import { resolvePanelSectionLayout } from '../../../shared/utils/panel-section';
import { PanelModel } from '../../../shared/models/elements/panel.model';
import { ColumnModel } from '../../../shared/models/structure/column.model';
import { ElementBaseModel } from '../../../shared/models/structure/element-base.model';
import { DynamicTextPipe } from '../../../shared/pipes/dynamic-text.pipe';
import { UiTranslatePipe } from '../../../shared/pipes/ui-translate.pipe';
import { isMobileViewport as isMobileViewportWidth } from '../../../shared/utils/viewport-breakpoints';
import { NVB_ELEMENT_IDENTITY_HOST } from '../../../shared/components/element-wrapper/element-identity-host';
import { markForCheckOnPropertyChange } from '../../../shared/utils/mark-for-check-on-property-change';

@Component({
  selector: 'runtime-panel-element',

  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiTranslatePipe, DynamicTextPipe, NgStyle, NgTemplateOutlet],
  templateUrl: './runtime-panel-element.html',
  styleUrl: './runtime-panel-element.scss',

  host: { ...NVB_ELEMENT_IDENTITY_HOST },
})
export class RuntimePanelElement {
  model = input<PanelModel | ElementBaseModel | null>(null);

  private readonly propertyChangeRefresh = markForCheckOnPropertyChange(() => this.model());
  column = input<ColumnModel | null>(null);
  isMobileView = input<boolean>(false);
  hasContent = input<boolean>(false);
  rowsTemplate = input<TemplateRef<any> | null>(null);
  projectedContext = input<Record<string, unknown> | null>(null);

  hasHeaderContent = computed<boolean>(() => {
    const label = String(this.model()?.label ?? '').trim();
    const description = String(this.model()?.description ?? '').trim();
    return label.length > 0 || description.length > 0;
  });

  section = computed(() =>
    resolvePanelSectionLayout(this.model() as unknown as Record<string, unknown> | null),
  );

  panelStyle = computed<Record<string, string | null>>(() => {
    if (this.section().active) {
      return this.section().style;
    }
    const showBorder = this.model()?.['showBorder'] !== false;
    const configuredBorderWidth = this.normalizeCssSize(this.model()?.['panelBorderWidth']);
    const borderColor = this.normalizeCssColor(this.model()?.['panelBorderColor']);
    const basePadding = this.normalizeCssSize(this.model()?.['panelPadding']);
    const mobilePadding = this.normalizeCssSize(this.model()?.['mobilePadding']);
    const useMobileOverride = this.isMobileView() || this.isRealMobileViewport();
    return {
      width: '100%',
      padding: useMobileOverride ? mobilePadding || basePadding : basePadding,
      'border-radius': this.normalizeCssSize(this.model()?.['panelRadius']),
      'box-shadow': this.normalizeCssShadow(this.model()?.['panelShadow']),
      'background-color': this.normalizeCssColor(this.model()?.['panelBackgroundColor']),
      'border-width': showBorder ? configuredBorderWidth : '0',
      'border-style': showBorder ? (configuredBorderWidth ? 'solid' : null) : 'none',
      'border-color': showBorder ? borderColor : 'transparent',
    };
  });

  headerStyle = computed<Record<string, string | null>>(() => {
    const underlineEnabled = Boolean(this.model()?.['titleUnderline']);
    const underlineWidth = underlineEnabled
      ? this.normalizeCssSize(this.model()?.['titleUnderlineWidth'] ?? 1)
      : null;
    return {
      'border-bottom-width': underlineWidth,
      'border-bottom-style': underlineWidth ? 'solid' : 'none',
      'border-bottom-color': underlineEnabled
        ? this.normalizeCssColor(this.model()?.['titleUnderlineColor']) ||
          'var(--nvb-color-neutral-300)'
        : null,
      'padding-bottom': underlineWidth ? '8px' : null,
      'margin-bottom': underlineWidth ? '8px' : null,
    };
  });

  contentStyle = computed<Record<string, string | null>>(() => {
    return {
      'justify-content': this.normalizeJustify(this.model()?.['contentJustify']),
      'align-items': this.normalizeAlign(this.model()?.['contentAlign']),
      gap: this.normalizeCssSize(this.model()?.['contentGap']),
    };
  });

  private normalizeCssColor(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    return normalized || null;
  }

  private normalizeCssShadow(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    return normalized || null;
  }

  private normalizeJustify(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    return normalized || null;
  }

  private normalizeAlign(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    return normalized || null;
  }

  private normalizeCssSize(value: unknown): string | null {
    const normalized = String(value ?? '').trim();
    if (!normalized) {
      return null;
    }
    if (/^-?\d+(\.\d+)?$/.test(normalized)) {
      return `${normalized}px`;
    }
    return normalized;
  }

  private isRealMobileViewport(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return isMobileViewportWidth();
  }
}
