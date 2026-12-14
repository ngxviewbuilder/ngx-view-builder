# Ngx View Builder Validator

Headless, server style validation entry point.

## Files

- `ngx-view-builder-validator.ts`
  component logic and HTTP validation orchestration
- `ngx-view-builder-validator.types.ts`
  validator request, response and error contracts
- `ngx-view-builder-validator.html`
  template
- `ngx-view-builder-validator.scss`
  styles

## Usage rule

When a host application needs the validator contracts, import the types from
`ngx-view-builder-validator.ts` or straight from `ngx-view-builder-validator.types.ts`
rather than duplicating them elsewhere.
