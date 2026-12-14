import type { RuntimeVariableSourceType } from '@ngxviewbuilder/runtime';

export interface IRuntimeVariableRow {
  name: string;

  title: string;

  sourceType: RuntimeVariableSourceType;

  source: string;

  expression: string;

  constantValueText: string;

  fallbackValueText: string;

  includeInDataJson: boolean;

  targetPath: string;

  refreshOnChange: boolean;

  refreshPathsText: string;
}
