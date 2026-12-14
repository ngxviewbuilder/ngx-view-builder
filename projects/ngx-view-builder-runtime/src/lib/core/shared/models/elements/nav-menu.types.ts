/** A link, a small section heading, or a line between groups. */
export type NavMenuItemKind = 'link' | 'heading' | 'divider';

export type NavMenuOrientation = 'vertical' | 'horizontal';

export interface INavMenuItem {
  id: string;

  kind: NavMenuItemKind;

  label: string;

  icon?: string;

  /** An app route such as `/contacts`, or a full url. */
  route?: string;

  /** Short text after the label, usually a count such as `{openTasks}`. Hidden when empty or 0. */
  badge?: string;

  visibleIf?: string;

  /** Active only on exactly this url. Off: also active on the routes under it. */
  exact?: boolean;

  /**
   * Sub-links shown when this link is opened. A link with children opens and closes
   * instead of navigating. One level only; children draw no icon.
   */
  children?: INavMenuItem[];
}
