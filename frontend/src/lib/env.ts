const viteEnv = (import.meta as ImportMeta & {
  env?: Record<string, string | boolean | undefined>;
}).env;
const isProd = viteEnv?.PROD === true;
const rawBaseUrl =
  typeof viteEnv?.VITE_API_BASE_URL === 'string'
    ? viteEnv.VITE_API_BASE_URL
    : isProd
      ? ''
      : 'http://localhost:8000';
const rawApiPrefix =
  typeof viteEnv?.VITE_API_PREFIX === 'string' ? viteEnv.VITE_API_PREFIX : '/api/v1';
const rawAppName =
  typeof viteEnv?.VITE_APP_NAME === 'string' ? viteEnv.VITE_APP_NAME : 'SGHUL Next Generation';

export const env = {
  apiBaseUrl: rawBaseUrl.replace(/\/+$/, ''),
  apiPrefix: rawApiPrefix.startsWith('/') ? rawApiPrefix.replace(/\/+$/, '') : `/${rawApiPrefix.replace(/\/+$/, '')}`,
  appName: rawAppName,
} as const;

export function buildApiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${env.apiBaseUrl}${env.apiPrefix}${normalized}`;
}

export function buildRootUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${env.apiBaseUrl}${normalized}`;
}
