import { ElementBaseModel } from '../structure/element-base.model';
import { ISplitterPanel, SplitterOrientation } from './splitter.types';

export type { ISplitterPanel, SplitterOrientation } from './splitter.types';

export class SplitterModel extends ElementBaseModel {
  panels: ISplitterPanel[] = [
    { label: 'Panel 1', value: 'panel1' },
    { label: 'Panel 2', value: 'panel2' },
  ];

  orientation: SplitterOrientation = 'horizontal';

  gutterSize = 8;

  minPanelSize = 10;

  showPanelHeaders = true;

  allowResize = true;

  stateful = false;

  stateKey = '';

  constructor(data?: Partial<SplitterModel>) {
    super();
    if (data) {
      Object.assign(this, data);
    }
    this.panels = this.normalizePanels(this.panels);
    this.orientation = this.orientation === 'vertical' ? 'vertical' : 'horizontal';
    this.gutterSize = this.normalizeInt(this.gutterSize, 2, 40, 8);
    this.minPanelSize = this.normalizeInt(this.minPanelSize, 1, 45, 10);
    this.showPanelHeaders = this.showPanelHeaders !== false;
    this.allowResize = this.allowResize !== false;
    this.stateful = Boolean(this.stateful);
    this.stateKey = String(this.stateKey ?? '').trim();
  }

  resolveStateKey(): string {
    const explicitKey = String(this.stateKey ?? '').trim();
    if (explicitKey) {
      return explicitKey;
    }
    const elementName = String(this.name ?? '').trim() || 'splitter';
    return `nvb-splitter:${elementName}`;
  }

  private normalizePanels(rawPanels: unknown): ISplitterPanel[] {
    if (!Array.isArray(rawPanels) || rawPanels.length === 0) {
      return [
        { label: 'Panel 1', value: 'panel1' },
        { label: 'Panel 2', value: 'panel2' },
      ];
    }
    const normalized = rawPanels
      .map((rawPanel, index) => {
        const panel = rawPanel as Record<string, unknown>;
        const label = String(panel?.['label'] ?? '').trim() || `Panel ${index + 1}`;
        const value = String(panel?.['value'] ?? '').trim() || `panel${index + 1}`;
        const visibleIf = String(panel?.['visibleIf'] ?? '').trim();
        return {
          label,
          value,
          visibleIf: visibleIf || undefined,
        } as ISplitterPanel;
      })
      .filter((panel) => String(panel.value ?? '').trim().length > 0);
    if (normalized.length === 0) {
      return [
        { label: 'Panel 1', value: 'panel1' },
        { label: 'Panel 2', value: 'panel2' },
      ];
    }
    return normalized;
  }

  private normalizeInt(value: unknown, min: number, max: number, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return fallback;
    }
    const normalized = Math.floor(parsed);
    return Math.max(min, Math.min(max, normalized));
  }
}
