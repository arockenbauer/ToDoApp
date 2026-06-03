import { PRIORITIES, STATUSES, type Priority, type TodoInput, type TodoStatus } from '../../shared/types.js';

export class ValidationError extends Error {
  status = 400;
}

function parseEnum<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new ValidationError(`${field} is invalid`);
  }
  return value as T;
}

export function validateTodoInput(body: unknown, partial = false): Partial<TodoInput> {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body is required');
  }

  const record = body as Record<string, unknown>;
  const input: Partial<TodoInput> = {};

  if ('title' in record || !partial) {
    if (typeof record.title !== 'string') {
      throw new ValidationError('Title is required');
    }
    const title = record.title.trim();
    if (title.length < 1 || title.length > 160) {
      throw new ValidationError('Title must be between 1 and 160 characters');
    }
    input.title = title;
  }

  if ('description' in record || !partial) {
    if (record.description === undefined || record.description === null) {
      input.description = '';
    } else if (typeof record.description !== 'string') {
      throw new ValidationError('Description must be text');
    } else if (record.description.length > 2000) {
      throw new ValidationError('Description must be 2000 characters or fewer');
    } else {
      input.description = record.description.trim();
    }
  }

  if ('priority' in record || !partial) {
    input.priority = parseEnum<Priority>(record.priority, PRIORITIES, 'Priority');
  }

  if ('status' in record || !partial) {
    input.status = parseEnum<TodoStatus>(record.status, STATUSES, 'Status');
  }

  return input;
}
