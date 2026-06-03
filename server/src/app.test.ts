import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from './app.js';
import { TodoStore } from './db.js';
import { LoginBackoff } from './rateLimit.js';

function testApp() {
  return createApp({
    config: {
      dbPath: ':memory:',
      email: 'admin@todo.local',
      password: 'secret-password',
      sessionSecret: 'test-secret',
      nodeEnv: 'test'
    },
    store: new TodoStore(':memory:'),
    backoff: new LoginBackoff()
  });
}

async function login(agent: request.Agent) {
  await agent.post('/api/auth/login').send({ email: 'admin@todo.local', password: 'secret-password' }).expect(200);
}

describe('auth', () => {
  it('logs in, returns a session, and logs out', async () => {
    const { app, store } = testApp();
    const agent = request.agent(app);

    await agent.get('/api/auth/session').expect(200).expect(({ body }) => {
      expect(body.user).toBeNull();
    });

    await login(agent);
    await agent.get('/api/auth/session').expect(200).expect(({ body }) => {
      expect(body.user.email).toBe('admin@todo.local');
    });

    await agent.post('/api/auth/logout').expect(204);
    store.close();
  });

  it('applies progressive login backoff', async () => {
    const { app, store } = testApp();
    const agent = request.agent(app);

    await agent.post('/api/auth/login').send({ email: 'admin@todo.local', password: 'bad' }).expect(401).expect(({ body }) => {
      expect(body.retryAfter).toBe(5);
    });

    await agent.post('/api/auth/login').send({ email: 'admin@todo.local', password: 'bad' }).expect(429).expect(({ body }) => {
      expect(body.retryAfter).toBeGreaterThan(0);
    });
    store.close();
  });

  it('keeps the session cookie usable over plain HTTP when secure mode is auto', async () => {
    const { app, store } = createApp({
      config: {
        dbPath: ':memory:',
        email: 'admin@todo.local',
        password: 'secret-password',
        sessionSecret: 'test-secret',
        nodeEnv: 'production',
        sessionSecure: 'auto'
      },
      store: new TodoStore(':memory:'),
      backoff: new LoginBackoff()
    });

    await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@todo.local', password: 'secret-password' })
      .expect(200)
      .expect((response) => {
        const cookie = response.headers['set-cookie']?.join('; ') ?? '';
        expect(cookie).toContain('todo.sid=');
        expect(cookie).not.toContain('Secure');
      });

    store.close();
  });
});

describe('todos', () => {
  it('requires authentication', async () => {
    const { app, store } = testApp();
    await request(app).get('/api/todos').expect(401);
    store.close();
  });

  it('creates, updates, sorts, and deletes todos', async () => {
    const { app, store } = testApp();
    const agent = request.agent(app);
    await login(agent);

    const low = await agent.post('/api/todos').send({
      title: 'Low task',
      description: '',
      priority: 'LOW',
      status: 'TODO'
    }).expect(201);

    const urgent = await agent.post('/api/todos').send({
      title: 'Urgent task',
      description: 'Now',
      priority: 'URGENT',
      status: 'TODO'
    }).expect(201);

    await agent.get('/api/todos?sort=priority&direction=desc').expect(200).expect(({ body }) => {
      expect(body.todos.map((todo: any) => todo.title)).toEqual(['Urgent task', 'Low task']);
    });

    await agent.patch(`/api/todos/${low.body.todo.id}`).send({ status: 'DONE' }).expect(200).expect(({ body }) => {
      expect(body.todo.status).toBe('DONE');
    });

    await agent.delete(`/api/todos/${urgent.body.todo.id}`).expect(204);
    await agent.get('/api/todos').expect(200).expect(({ body }) => {
      expect(body.todos).toHaveLength(1);
    });
    store.close();
  });

  it('validates payloads', async () => {
    const { app, store } = testApp();
    const agent = request.agent(app);
    await login(agent);

    await agent.post('/api/todos').send({
      title: '',
      description: '',
      priority: 'NOPE',
      status: 'TODO'
    }).expect(400);
    store.close();
  });
});
