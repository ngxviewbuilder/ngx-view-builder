export interface IRuntimeRouteVariables {
  url: string;

  id?: unknown;

  params: Record<string, unknown>;

  queryParams: Record<string, unknown>;

  data: Record<string, unknown>;

  fragment: string | null;

  /**
   * Value passed via Angular Router's `NavigationExtras.state` by the navigation that
   * landed on this route (e.g. a `navigate` action's `passResponseAsNavigationState`).
   * Angular stores this in `history.state`, so it survives only for the in-app
   * navigation that set it - a hard refresh or a direct URL open leaves it empty.
   */
  state: Record<string, unknown>;
}
