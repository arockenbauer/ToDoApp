import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, Edit3, ListFilter, LogOut, Plus, Search, Trash2, X } from 'lucide-react';
import { PRIORITIES, STATUSES, type Priority, type Todo, type TodoInput, type TodoSort, type TodoStatus, type UserSession } from '../../shared/types';
import { ApiError, api, type TodoFilters } from './api';

const priorityLabel: Record<Priority, string> = {
  URGENT: 'Urgent',
  HIGH: 'Haute',
  NORMAL: 'Normale',
  LOW: 'Basse'
};

const statusLabel: Record<TodoStatus, string> = {
  TODO: 'À faire',
  IN_PROGRESS: 'En cours',
  DONE: 'Terminé'
};

const emptyTodo: TodoInput = {
  title: '',
  description: '',
  priority: 'NORMAL',
  status: 'TODO'
};

export function App() {
  const [user, setUser] = useState<UserSession | null>(null);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    api.session()
      .then(({ user }) => setUser(user))
      .finally(() => setBooting(false));
  }, []);

  if (booting) {
    return <div className="boot">Chargement</div>;
  }

  return user ? <TodoDashboard user={user} onLogout={() => setUser(null)} /> : <LoginScreen onLogin={setUser} />;
}

function LoginScreen({ onLogin }: { onLogin: (user: UserSession) => void }) {
  const [email, setEmail] = useState('admin@todo.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [retryAfter, setRetryAfter] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!retryAfter) return;
    const timer = window.setInterval(() => {
      setRetryAfter((value) => value && value > 1 ? value - 1 : null);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAfter]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const result = await api.login(email, password);
      onLogin(result.user);
    } catch (error) {
      if (error instanceof ApiError) {
        setRetryAfter(error.retryAfter ?? null);
        setError(error.status === 429 ? `Trop d'essais. Réessayez dans ${error.retryAfter}s.` : 'Identifiants invalides.');
      } else {
        setError('Impossible de se connecter.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel" aria-label="Connexion">
        <div>
          <p className="eyebrow">Todo Control</p>
          <h1>Connexion</h1>
          <p className="muted">Compte unique configuré côté serveur.</p>
        </div>
        <form onSubmit={handleSubmit} className="login-form">
          <label>
            Email
            <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="username" />
          </label>
          <label>
            Mot de passe
            <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button" disabled={loading || Boolean(retryAfter)} type="submit">
            {loading ? 'Connexion...' : retryAfter ? `${retryAfter}s` : 'Se connecter'}
          </button>
        </form>
      </section>
    </main>
  );
}

function TodoDashboard({ user, onLogout }: { user: UserSession; onLogout: () => void }) {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [filters, setFilters] = useState<TodoFilters>({ search: '', priority: 'ALL', sort: 'priority', direction: 'desc' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drawerTodo, setDrawerTodo] = useState<Todo | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draggingId, setDraggingId] = useState<number | null>(null);

  async function loadTodos(nextFilters = filters) {
    setLoading(true);
    setError('');
    try {
      const result = await api.listTodos(nextFilters);
      setTodos(result.todos);
    } catch {
      setError('Impossible de charger les todos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => loadTodos(filters), 150);
    return () => window.clearTimeout(timer);
  }, [filters.search, filters.priority, filters.sort, filters.direction]);

  const grouped = useMemo(() => {
    return Object.fromEntries(STATUSES.map((status) => [status, todos.filter((todo) => todo.status === status)])) as Record<TodoStatus, Todo[]>;
  }, [todos]);

  async function handleLogout() {
    await api.logout();
    onLogout();
  }

  async function handleSave(input: TodoInput, id?: number) {
    if (id) {
      await api.updateTodo(id, input);
    } else {
      await api.createTodo(input);
    }
    setDrawerOpen(false);
    setDrawerTodo(null);
    await loadTodos();
  }

  async function handleDelete(todo: Todo) {
    if (!window.confirm(`Supprimer "${todo.title}" ?`)) return;
    await api.deleteTodo(todo.id);
    await loadTodos();
  }

  async function moveTodo(todo: Todo, status: TodoStatus) {
    if (todo.status === status) return;
    setTodos((current) => current.map((item) => item.id === todo.id ? { ...item, status } : item));
    try {
      await api.updateTodo(todo.id, { status });
      await loadTodos();
    } catch {
      setError('Déplacement impossible.');
      await loadTodos();
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Todo Control</p>
          <h1>Tableau de bord</h1>
        </div>
        <div className="top-actions">
          <span className="user-pill">{user.email}</span>
          <button className="icon-button" title="Déconnexion" onClick={handleLogout}><LogOut size={18} /></button>
        </div>
      </header>

      <section className="toolbar" aria-label="Filtres">
        <div className="search-box">
          <Search size={18} />
          <input placeholder="Rechercher" value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} />
        </div>
        <label className="select-label">
          <ListFilter size={16} />
          <select value={filters.priority} onChange={(event) => setFilters({ ...filters, priority: event.target.value as Priority | 'ALL' })}>
            <option value="ALL">Toutes priorités</option>
            {PRIORITIES.map((priority) => <option key={priority} value={priority}>{priorityLabel[priority]}</option>)}
          </select>
        </label>
        <select aria-label="Tri" value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value as TodoSort })}>
          <option value="priority">Priorité</option>
          <option value="updatedAt">Mise à jour</option>
          <option value="createdAt">Création</option>
        </select>
        <select aria-label="Direction" value={filters.direction} onChange={(event) => setFilters({ ...filters, direction: event.target.value as 'asc' | 'desc' })}>
          <option value="desc">Descendant</option>
          <option value="asc">Ascendant</option>
        </select>
        <button className="primary-button compact" onClick={() => { setDrawerTodo(null); setDrawerOpen(true); }}>
          <Plus size={17} />
          Ajouter
        </button>
      </section>

      {error && <p className="banner-error" role="alert">{error}</p>}
      {loading ? <div className="board-state">Chargement des todos</div> : (
        <section className="kanban" aria-label="Todos">
          {STATUSES.map((status) => (
            <div
              className="column"
              key={status}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                const todo = todos.find((item) => item.id === draggingId);
                if (todo) void moveTodo(todo, status);
                setDraggingId(null);
              }}
            >
              <div className="column-head">
                <h2>{statusLabel[status]}</h2>
                <span>{grouped[status].length}</span>
              </div>
              <div className="cards">
                {grouped[status].map((todo) => (
                  <article className="todo-card" key={todo.id} draggable onDragStart={() => setDraggingId(todo.id)} onDragEnd={() => setDraggingId(null)}>
                    <div className="card-top">
                      <span className={`priority priority-${todo.priority.toLowerCase()}`}>{priorityLabel[todo.priority]}</span>
                      {todo.status === 'DONE' ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}
                    </div>
                    <h3>{todo.title}</h3>
                    {todo.description && <p>{todo.description}</p>}
                    <div className="card-actions">
                      <button className="icon-button small" title="Modifier" onClick={() => { setDrawerTodo(todo); setDrawerOpen(true); }}><Edit3 size={16} /></button>
                      <button className="icon-button small danger" title="Supprimer" onClick={() => void handleDelete(todo)}><Trash2 size={16} /></button>
                    </div>
                  </article>
                ))}
                {!grouped[status].length && <div className="empty-card">Aucune todo</div>}
              </div>
            </div>
          ))}
        </section>
      )}

      {drawerOpen && (
        <TodoDrawer
          todo={drawerTodo}
          onClose={() => { setDrawerOpen(false); setDrawerTodo(null); }}
          onSave={handleSave}
        />
      )}
    </main>
  );
}

function TodoDrawer({ todo, onClose, onSave }: { todo: Todo | null; onClose: () => void; onSave: (input: TodoInput, id?: number) => Promise<void> }) {
  const [input, setInput] = useState<TodoInput>(todo ?? emptyTodo);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!input.title.trim()) {
      setError('Le titre est requis.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({ ...input, title: input.title.trim() }, todo?.id);
    } catch {
      setError('Enregistrement impossible.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer" aria-label={todo ? 'Modifier la todo' : 'Ajouter une todo'}>
        <div className="drawer-head">
          <div>
            <p className="eyebrow">{todo ? 'Modifier' : 'Nouvelle todo'}</p>
            <h2>{todo ? 'Mettre à jour' : 'Créer une todo'}</h2>
          </div>
          <button className="icon-button" title="Fermer" onClick={onClose}><X size={18} /></button>
        </div>
        <form className="drawer-form" onSubmit={handleSubmit}>
          <label>
            Titre
            <input maxLength={160} value={input.title} onChange={(event) => setInput({ ...input, title: event.target.value })} />
          </label>
          <label>
            Description
            <textarea maxLength={2000} rows={6} value={input.description} onChange={(event) => setInput({ ...input, description: event.target.value })} />
          </label>
          <label>
            Priorité
            <select value={input.priority} onChange={(event) => setInput({ ...input, priority: event.target.value as Priority })}>
              {PRIORITIES.map((priority) => <option key={priority} value={priority}>{priorityLabel[priority]}</option>)}
            </select>
          </label>
          <label>
            Statut
            <select value={input.status} onChange={(event) => setInput({ ...input, status: event.target.value as TodoStatus })}>
              {STATUSES.map((status) => <option key={status} value={status}>{statusLabel[status]}</option>)}
            </select>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="drawer-actions">
            <button type="button" className="secondary-button" onClick={onClose}>Annuler</button>
            <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
          </div>
        </form>
      </aside>
    </div>
  );
}
