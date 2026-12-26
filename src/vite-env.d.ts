/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FRONTEND_VERSION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
