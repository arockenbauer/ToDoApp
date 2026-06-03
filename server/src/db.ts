import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { PRIORITIES, type Priority, type SortDirection, type Todo, type TodoInput, type TodoSort, type TodoStatus } from '../../shared/types.js';

export interface TodoQuery {
  search?: string;
  priority?: Priority;
  status?: TodoStatus;
  sort?: TodoSort;
  direction?: SortDirection;
}

const priorityRank = new Map<Priority, number>(PRIORITIES.map((priority, index) => [priority, index + 1]));

export class TodoStore {
  private db: Database.Database;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }

    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS todos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        priority TEXT NOT NULL CHECK(priority IN ('URGENT', 'HIGH', 'NORMAL', 'LOW')),
        status TEXT NOT NULL CHECK(status IN ('TODO', 'IN_PROGRESS', 'DONE')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  list(query: TodoQuery = {}): Todo[] {
    const clauses: string[] = [];
    const params: Record<string, string> = {};

    if (query.search) {
      clauses.push('(title LIKE @search OR description LIKE @search)');
      params.search = `%${query.search}%`;
    }

    if (query.priority) {
      clauses.push('priority = @priority');
      params.priority = query.priority;
    }

    if (query.status) {
      clauses.push('status = @status');
      params.status = query.status;
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const sort = query.sort ?? 'priority';
    const direction = query.direction === 'asc' ? 'ASC' : 'DESC';
    const orderBy = sort === 'priority'
      ? `CASE priority WHEN 'URGENT' THEN 4 WHEN 'HIGH' THEN 3 WHEN 'NORMAL' THEN 2 ELSE 1 END ${direction}, updated_at DESC`
      : `${sort === 'createdAt' ? 'created_at' : 'updated_at'} ${direction}`;

    const rows = this.db.prepare(`SELECT * FROM todos ${where} ORDER BY ${orderBy}`).all(params);
    return rows.map(mapTodo);
  }

  create(input: TodoInput): Todo {
    const now = new Date().toISOString();
    const result = this.db.prepare(`
      INSERT INTO todos (title, description, priority, status, created_at, updated_at)
      VALUES (@title, @description, @priority, @status, @createdAt, @updatedAt)
    `).run({
      title: input.title,
      description: input.description ?? '',
      priority: input.priority,
      status: input.status,
      createdAt: now,
      updatedAt: now
    });

    return this.get(Number(result.lastInsertRowid));
  }

  get(id: number): Todo {
    const row = this.db.prepare('SELECT * FROM todos WHERE id = ?').get(id);
    if (!row) {
      throw new Error('Todo not found');
    }
    return mapTodo(row);
  }

  update(id: number, input: Partial<TodoInput>): Todo | null {
    const existing = this.db.prepare('SELECT * FROM todos WHERE id = ?').get(id);
    if (!existing) {
      return null;
    }

    const current = mapTodo(existing);
    const updated = {
      title: input.title ?? current.title,
      description: input.description ?? current.description,
      priority: input.priority ?? current.priority,
      status: input.status ?? current.status,
      updatedAt: new Date().toISOString(),
      id
    };

    this.db.prepare(`
      UPDATE todos
      SET title = @title, description = @description, priority = @priority, status = @status, updated_at = @updatedAt
      WHERE id = @id
    `).run(updated);

    return this.get(id);
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM todos WHERE id = ?').run(id);
    return result.changes > 0;
  }

  close(): void {
    this.db.close();
  }
}

function mapTodo(row: any): Todo {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    priority: row.priority,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
