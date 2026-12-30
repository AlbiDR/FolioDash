/** Set by the build: true only in the local acceptance build (config/vite.acceptance.config.ts). */
declare const __SYNTHETIC_ACCEPTANCE__: boolean;

interface ImportMetaEnv {
  /** Set only for FolioDash Dev (config/vite.dev-app.config.ts): the made-up key its demo opens with. */
  readonly VITE_DEMO_PRICE_KEY?: string;
}
