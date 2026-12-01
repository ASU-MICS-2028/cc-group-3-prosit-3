/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of api/app.py. Empty or unset: the app shows sample data. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
