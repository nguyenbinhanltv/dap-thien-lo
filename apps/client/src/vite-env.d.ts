/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'idle' = bản build vào thẳng game idle (xem `base/flags.ts`, docs/handbook/release.md mục 5). */
  readonly VITE_DEFAULT_GAME?: string;
}
