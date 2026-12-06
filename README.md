# J's Cafe IMS

A cafe inventory and order management system built with React, Tailwind CSS, Express, and Supabase Postgres.

## Requirements

- Node.js 18 or newer
- A Supabase project
- MongoDB Community Server or Docker Desktop only if migrating existing MongoDB data

## Run locally

1. Create a Supabase project and run [`server/supabase/schema.sql`](./server/supabase/schema.sql) in its SQL Editor.
2. Copy `.env.example` to `.env` in this folder.
3. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and a secure `JWT_SECRET` in `.env`. Keep the service-role key server-side; never add it to frontend configuration.
4. Install dependencies with `npm install`.
5. To preserve an existing MongoDB database, ensure MongoDB is running and `MONGODB_URI` points to it, then run `npm run migrate`. The migration preserves MongoDB IDs, is safe to rerun, and does not delete source records.
6. Add or synchronize the cafe menu, inside tables, and configured admin account with `npm run seed`.
7. Start the frontend and API with `npm run dev`.
8. Open http://localhost:5173 and sign in using `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`.

The `MONGODB_URI` setting is only used by the one-time migration script; the application itself reads and writes Supabase Postgres. The seed script synchronizes menu prices and four inside tables, removes the previous sample products and employees, and creates the configured admin account. Menu items start with zero stock; enter actual quantities in Inventory before taking orders.

Supabase credentials and JWT secrets must be kept in environment variables and a secret manager in deployed environments.

## Scripts

- `npm run dev` — run the Express API and Vite frontend
- `npm run build` — build the frontend for production
- `npm run seed` — insert starter records into Supabase
- `npm run migrate` — copy existing MongoDB records to Supabase (requires both databases)
- `npm start` — run the API in production
