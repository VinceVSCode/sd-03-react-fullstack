/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Where the SD-02 API lives. Default: /api (proxied by Vite and by nginx). */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
