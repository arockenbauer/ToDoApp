export const PRIORITIES = ['URGENT', 'HIGH', 'NORMAL', 'LOW'] as const;
export const STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;

export type Priority = (typeof PRIORITIES)[number];
export type TodoStatus = (typeof STATUSES)[number];

export interface Todo {
  id: number;
  title: string;
  description: string;
  priority: Priority;
  status: TodoStatus;
  createdAt: string;
  updatedAt: string;
}

export interface UserSession {
  email: string;
}

export type TodoSort = 'priority' | 'createdAt' | 'updatedAt';
export type SortDirection = 'asc' | 'desc';

export interface TodoInput {
  title: string;
  description?: string;
  priority: Priority;
  status: TodoStatus;
}
