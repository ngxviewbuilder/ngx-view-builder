// Jexl ships no typings for its parser internals; jexl-grammar.ts needs two of them.
declare module 'jexl/dist/parser/states' {
  export const states: Record<
    string,
    {
      tokenTypes?: Record<string, { toState?: string; handler?: (...args: unknown[]) => void }>;
      completable?: boolean;
    }
  >;
}

declare module 'jexl/dist/parser/handlers' {
  export function ternaryStart(this: unknown): void;
}
