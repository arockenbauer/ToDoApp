import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('App', () => {
  it('renders the login screen when no session exists', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ user: null }));

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument();
  });

  it('shows kanban columns after a valid login', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ user: null }))
      .mockResolvedValueOnce(jsonResponse({ user: { email: 'admin@todo.local' } }))
      .mockResolvedValueOnce(jsonResponse({ todos: [] }));

    render(<App />);
    await screen.findByRole('heading', { name: 'Connexion' });

    await userEvent.type(screen.getByLabelText('Mot de passe'), 'change-me-local-password');
    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));

    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument();
    expect(await screen.findByText('À faire')).toBeInTheDocument();
    expect(screen.getByText('En cours')).toBeInTheDocument();
    expect(screen.getByText('Terminé')).toBeInTheDocument();
  });

  it('surfaces login rate-limit errors', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ user: null }))
      .mockResolvedValueOnce(jsonResponse({ message: 'Too many login attempts', retryAfter: 5 }, 429));

    render(<App />);
    await screen.findByRole('heading', { name: 'Connexion' });

    await userEvent.type(screen.getByLabelText('Mot de passe'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Trop d'essais");
  });
});

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}
