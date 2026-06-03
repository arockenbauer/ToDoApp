# Todo App

Application Todo full-stack TypeScript avec React, Express, SQLite, session cookie HTTP-only et login avec backoff progressif.

## Lancer en local

```bash
npm install
npm run dev
```

Frontend : http://localhost:5173  
API : http://localhost:3001

Sans fichier `.env`, le compte de développement est :

```txt
TODO_USER_EMAIL=admin@todo.local
TODO_USER_PASSWORD=change-me-local-password
```

Pour personnaliser le compte, copie `.env.example` vers `.env` et change les valeurs.

## Commandes

```bash
npm test
npm run build
npm start
```

`npm start` sert le build client depuis Express pour un lancement local.
