import type { Priority, SortDirection, Todo, TodoInput, TodoSort, TodoStatus, UserSession } from '../../shared/types';

interface ApiErrorPayload {
  message?: string;
  retryAfter?: number;
}

export class ApiError extends Error {
  status: number;
  retryAfter?: number;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message ?? 'Request failed');
    this.status = status;
    this.retryAfter = payload.retryAfter;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...init.headers
    },
    ...init
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new ApiError(response.status, payload);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export interface TodoFilters {
  search: string;
  priority: Priority | 'ALL';
  sort: TodoSort;
  direction: SortDirection;
}

export const api = {
  session: () => request<{ user: UserSession | null }>('/api/auth/session'),
  login: (email: string, password: string) => request<{ user: UserSession }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  }),
  logout: () => request<void>('/api/auth/logout', { method: 'POST' }),
  listTodos: (filters: TodoFilters) => {
    const params = new URLSearchParams();
    if (filters.search) params.set('search', filters.search);
    if (filters.priority !== 'ALL') params.set('priority', filters.priority);
    params.set('sort', filters.sort);
    params.set('direction', filters.direction);
    return request<{ todos: Todo[] }>(`/api/todos?${params.toString()}`);
  },
  createTodo: (input: TodoInput) => request<{ todo: Todo }>('/api/todos', {
    method: 'POST',
    body: JSON.stringify(input)
  }),
  updateTodo: (id: number, input: Partial<TodoInput>) => request<{ todo: Todo }>(`/api/todos/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input)
  }),
  deleteTodo: (id: number) => request<void>(`/api/todos/${id}`, { method: 'DELETE' })
};

export type { Priority, Todo, TodoInput, TodoStatus };
