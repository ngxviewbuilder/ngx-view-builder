import type { INgxViewBuilderValidationIssue } from '@ngxviewbuilder/runtime';
import type { IPage } from '@ngxviewbuilder/runtime';
import type { IElementActionConfig } from '@ngxviewbuilder/runtime';

export type PreviewDeviceMode = 'desktop' | 'tablet' | 'mobile';

export type PreviewControlPosition = 'top' | 'bottom' | 'both' | 'none';

export interface IViewportSettings {
  mobile?: number;

  tablet?: number;

  desktop?: number;
}

export interface IPreviewRuntimeSettings {
  mode?: 'default' | 'runtime';

  showToc?: boolean;

  navigationMode?: 'default' | 'stepper';

  allowStepWithoutValidation?: boolean;

  pageNavigationPosition?: PreviewControlPosition;

  stepperPosition?: PreviewControlPosition;

  actionButtonsPosition?: PreviewControlPosition;

  showValidateButton?: boolean;

  showSubmitButton?: boolean;

  showValidationIssuesModal?: boolean;

  renderAllPages?: boolean;

  headerActions?: IElementActionConfig[];

  footerActions?: IElementActionConfig[];
}

export interface IVisiblePageEntry {
  page: IPage;

  sourceIndex: number;
}

export interface IValidationIssueEntry extends INgxViewBuilderValidationIssue {
  elementLabel: string;

  pageName: string | null;

  pageSourceIndex: number;

  pageVisibleIndex: number;
}

export interface IValidationIssuePageGroup {
  pageName: string;

  sourceIndex: number;

  visibleIndex: number;

  issues: IValidationIssueEntry[];

  totalErrors: number;
}

export interface IPageLocation {
  pageName: string | null;

  pageSourceIndex: number;

  pageVisibleIndex: number;
}
