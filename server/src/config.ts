import dotenv from 'dotenv';

dotenv.config();

export interface AppConfig {
  email: string;
  password: string;
  sessionSecret: string;
  sessionSecure: boolean | 'auto';
  trustProxy: boolean;
  dbPath: string;
  port: number;
  nodeEnv: string;
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    email: overrides.email ?? process.env.TODO_USER_EMAIL ?? 'admin@todo.local',
    password: overrides.password ?? process.env.TODO_USER_PASSWORD ?? 'change-me-local-password',
    sessionSecret: overrides.sessionSecret ?? process.env.SESSION_SECRET ?? 'dev-session-secret-change-me',
    sessionSecure: overrides.sessionSecure ?? parseSessionSecure(process.env.SESSION_SECURE),
    trustProxy: overrides.trustProxy ?? process.env.TRUST_PROXY === 'true',
    dbPath: overrides.dbPath ?? process.env.DB_PATH ?? 'data/todos.sqlite',
    port: overrides.port ?? Number(process.env.PORT ?? 3001),
    nodeEnv: overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development'
  };
}

function parseSessionSecure(value: string | undefined): boolean | 'auto' {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return 'auto';
}
