import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { ElementWrapper } from '../../components/element-wrapper/element-wrapper';
import { DynamicTextPipe } from '../../pipes/dynamic-text.pipe';
import { StateService } from '../../services/state.service';
import { ProgressBarModel } from '../../models/elements/progress-bar.model';
import { DataService } from '../../services/data.service';

import { createElementTestId, toTestIdToken } from '../../utils/element-test-id';
@Component({
  selector: 'progress-bar-element',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ElementWrapper, NgClass, DynamicTextPipe],
  templateUrl: './progress-bar-element.html',
  styleUrl: './progress-bar-element.scss',
})
export class ProgressBarElement implements OnInit, OnDestroy {
  model = input.required<ProgressBarModel>();

  /** Test ids for this element, namespaced by its data path or name. */
  protected readonly tid = createElementTestId(this.model, 'nvb-progress-bar', 'progress-bar');

  /** Same token element-wrapper keys its label and description ids off. */
  protected readonly instanceToken = computed<string>(
    () => toTestIdToken(this.model()?.dataPath) || toTestIdToken(this.model()?.name),
  );

  dataSourceLoaded = signal<boolean>(false);

  isEditorView = signal<boolean>(StateService.isEditor());

  progressValue = signal<number>(0);

  progressMax = signal<number>(100);

  progressPercent = computed(() => {
    const min = this.model().resolveMin();
    const max = this.progressMax();
    const current = this.progressValue();
    const range = max - min;
    if (range <= 0) {
      return current >= max ? 100 : 0;
    }
    const rawPercent = ((current - min) / range) * 100;
    return Math.max(0, Math.min(100, rawPercent));
  });

  shellClass = computed(() => ({
    [`nvb-progress-bar--variant-${this.model().variant}`]: true,
    [`nvb-progress-bar--display-${this.model().displayType}`]: true,
    [`nvb-progress-bar--style-${this.model().styleType}`]: true,
  }));

  isCircular = computed(() => this.model().displayType === 'circular');

  trackAriaValueText = computed(() => {
    const current = this.formatNumber(this.progressValue());
    const max = this.formatNumber(this.progressMax());
    const percent = this.formatNumber(this.progressPercent());
    return `${current} of ${max} (${percent}%)`;
  });

  displayValue = computed(() => {
    const current = this.formatNumber(this.progressValue());
    const max = this.formatNumber(this.progressMax());
    return `${current} / ${max}`;
  });

  valueLabelText = computed(() => {
    const mode = this.model().valueLabelMode;
    if (mode === 'value') {
      return this.formatNumber(this.progressValue());
    }
    if (mode === 'fraction') {
      return this.displayValue();
    }
    return `${this.formatNumber(this.progressPercent())}%`;
  });

  circleCircumference = computed(() => 2 * Math.PI * 54);

  circleDashOffset = computed(
    () => this.circleCircumference() * (1 - this.progressPercent() / 100),
  );

  private readonly dataService = inject(DataService);

  private readonly injector = inject(Injector);

  private readonly onDataSourceLoadedHandler = (): void => {
    this.dataSourceLoaded.set(true);
    this.syncFromModel();
  };

  ngOnInit(): void {
    this.dataSourceLoaded.set(!this.model().dataSource || Boolean(this.model().dataSourceLoaded));
    this.isEditorView.set(StateService.isEditor());
    this.model().afterDataSourceLoad?.add(this.onDataSourceLoadedHandler);
    this.syncFromModel();

    effect(
      () => {
        const dataPath = String(this.model()?.dataPath ?? '').trim();
        if (!dataPath) {
          this.syncFromModel();
          return;
        }
        const latestValue = this.dataService.getValue(dataPath);
        if (latestValue !== undefined && !Object.is(this.model().value, latestValue)) {
          this.model().value = latestValue as unknown;
        }
        this.syncFromModel();
      },
      { injector: this.injector },
    );
  }

  ngOnDestroy(): void {
    this.model().afterDataSourceLoad?.remove(this.onDataSourceLoadedHandler);
  }

  private syncFromModel(): void {
    const state = this.model().resolveProgressState();
    this.progressMax.set(state.max);
    this.progressValue.set(state.value);
  }

  private formatNumber(value: number): string {
    if (!Number.isFinite(value)) {
      return '0';
    }
    if (Number.isInteger(value)) {
      return String(value);
    }
    return String(Number(value.toFixed(2)))
      .replace(/(\.\d*?)0+$/, '$1')
      .replace(/\.$/, '');
  }
}
