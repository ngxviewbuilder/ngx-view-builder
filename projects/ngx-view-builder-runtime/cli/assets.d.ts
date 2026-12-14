/** The AI assistant templates are bundled as text by scripts/build-runtime-cli.mjs. */
declare module '*.md' {
  const text: string;
  export default text;
}
