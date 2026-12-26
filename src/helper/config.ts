/**
 * Settings of this deployment. They are in a meta tag in index.html and not in the JavaScript:
 * browsers keep the hashed files under /assets for good, but ask for index.html on every visit,
 * so a changed setting reaches everyone without a new build. Vite fills in the values from .env,
 * the container from its environment (entrypoint.sh).
 */
export type AppConfig = Partial<Record<
  | 'apiUrl'
  | 'oidcAuthority'
  | 'oidcClientId'
  | 'oidcRedirectUri'
  | 'immichProxyUrl'
  | 'immichKioskUrl'
  | 'openobserveSite'
  | 'openobserveRumKey'
  | 'openobserveAppId'
  | 'openobserveOrg'
  | 'openobserveInsecureHttp'
  | 'openobserveEnabled',
  string
>>;

/** Drops values that are empty or were never filled in, so that the defaults apply. */
export function readConfig(values: Record<string, string | undefined>): AppConfig {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value && !/^(%VITE_\w+%|PLACEHOLDER_\w+)$/.test(value)),
  );
}

// The unit tests import modules that use this without a page.
const meta = typeof document === 'undefined'
  ? null
  : document.querySelector<HTMLMetaElement>('meta[name="app-config"]');

export const appConfig: AppConfig = readConfig({ ...meta?.dataset });
