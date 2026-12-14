import { toTestIdToken } from '@ngxviewbuilder/runtime';

/**
 * Test ids for the builder's own panels: `builder-<scope>-<part>[-<segment>…]`, e.g.
 * `builder-option-label-2`. Repeated editors (one per property row) are told apart by
 * the row around them, `property-row-<key>`, so a test scopes first and then asks for
 * the part: `getByTestId('property-row-options').getByTestId('builder-option-label-2')`.
 */
export function builderTestId(
  scope: string,
): (part: string, ...segments: Array<string | number | null | undefined>) => string {
  return (part, ...segments) =>
    ['builder', scope, part, ...segments.map((segment) => toTestIdToken(segment))]
      .filter((token) => String(token).length > 0)
      .join('-');
}
