import dns from 'node:dns';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import '../src/env.js';

// Some networks resolve api.supabase.com to IPv6 first and time out.
dns.setDefaultResultOrder('ipv4first');

const url = process.env.SUPABASE_URL;
const token = process.env.SUPABASE_ACCESS_TOKEN;

if (!url) {
  console.error('SUPABASE_URL is missing from the project .env file.');
  process.exit(1);
}
if (!token) {
  console.error('SUPABASE_ACCESS_TOKEN is missing. Create one at https://supabase.com/dashboard/account/tokens and add it to .env.');
  process.exit(1);
}

const ref = new URL(url).hostname.split('.')[0];
if (!/^[a-z0-9]{20}$/.test(ref)) {
  console.error(`Could not derive the project ref from SUPABASE_URL (got "${ref}").`);
  process.exit(1);
}

const sql = await readFile(fileURLToPath(new URL('../supabase/schema.sql', import.meta.url)), 'utf8');

const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ query: sql }),
});

const body = await response.text();
if (!response.ok) {
  console.error(`Schema apply failed (HTTP ${response.status}) for project ${ref}:`);
  console.error(body || '(empty response)');
  process.exit(1);
}

console.log(`Schema applied to project ${ref}.`);
if (body && body !== '[]') console.log(body);
