export const webEnv = {
  appName: import.meta.env.VITE_APP_NAME || 'SquadChoice',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1'
} as const;
