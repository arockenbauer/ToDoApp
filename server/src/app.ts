import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import session from 'express-session';
import cookieParser from 'cookie-parser';
import { PRIORITIES, STATUSES, type Priority, type SortDirection, type TodoSort, type TodoStatus } from '../../shared/types.js';
import { loadConfig, type AppConfig } from './config.js';
import { TodoStore } from './db.js';
import { LoginBackoff } from './rateLimit.js';
import { validateTodoInput, ValidationError } from './validation.js';

declare module 'express-session' {
  interface SessionData {
    user?: { email: string };
  }
}

export interface AppDeps {
  config?: Partial<AppConfig>;
  store?: TodoStore;
  backoff?: LoginBackoff;
}

export function createApp(deps: AppDeps = {}) {
  const config = loadConfig(deps.config);
  const store = deps.store ?? new TodoStore(config.dbPath);
  const backoff = deps.backoff ?? new LoginBackoff();
  const app = express();

  if (config.trustProxy) {
    app.set('trust proxy', 1);
  }

  app.use(express.json());
  app.use(cookieParser());
  app.use(session({
    name: 'todo.sid',
    secret: config.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.sessionSecure,
      maxAge: 1000 * 60 * 60 * 8
    }
  }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/session', (req, res) => {
    res.json({ user: req.session.user ?? null });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const key = `${req.ip}:${email}`;
    const limit = backoff.check(key);

    if (!limit.allowed) {
      return res.status(429).json({ message: 'Too many login attempts', retryAfter: limit.retryAfter });
    }

    if (email === config.email.toLowerCase() && safeEqual(password, config.password)) {
      backoff.reset(key);
      req.session.user = { email: config.email };
      return res.json({ user: req.session.user });
    }

    const retryAfter = backoff.recordFailure(key);
    return res.status(401).json({ message: 'Invalid email or password', retryAfter });
  });

  app.post('/api/auth/logout', requireAuth, (req, res, next) => {
    req.session.destroy((error) => {
      if (error) {
        next(error);
        return;
      }
      res.clearCookie('todo.sid');
      res.status(204).send();
    });
  });

  app.get('/api/todos', requireAuth, (req, res) => {
    res.json({
      todos: store.list({
        search: parseOptionalString(req.query.search),
        priority: parseOptionalEnum(req.query.priority, PRIORITIES),
        status: parseOptionalEnum(req.query.status, STATUSES),
        sort: parseSort(req.query.sort),
        direction: parseDirection(req.query.direction)
      })
    });
  });

  app.post('/api/todos', requireAuth, (req, res) => {
    const todo = store.create(validateTodoInput(req.body) as any);
    res.status(201).json({ todo });
  });

  app.patch('/api/todos/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: 'Invalid todo id' });
    }

    const todo = store.update(id, validateTodoInput(req.body, true));
    if (!todo) {
      return res.status(404).json({ message: 'Todo not found' });
    }
    return res.json({ todo });
  });

  app.delete('/api/todos/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ message: 'Invalid todo id' });
    }

    if (!store.delete(id)) {
      return res.status(404).json({ message: 'Todo not found' });
    }
    return res.status(204).send();
  });

  app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ValidationError) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error(error);
    return res.status(500).json({ message: 'Internal server error' });
  });

  return { app, store };
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.user) {
    res.status(401).json({ message: 'Authentication required' });
    return;
  }
  next();
}

function safeEqual(value: string, expected: string): boolean {
  const left = Buffer.from(value);
  const right = Buffer.from(expected);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function parseOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function parseOptionalEnum<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === 'string' && allowed.includes(value as T) ? value as T : undefined;
}

function parseSort(value: unknown): TodoSort {
  return value === 'createdAt' || value === 'updatedAt' || value === 'priority' ? value : 'priority';
}

function parseDirection(value: unknown): SortDirection {
  return value === 'asc' ? 'asc' : 'desc';
}
