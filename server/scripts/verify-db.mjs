import { createClient } from '@supabase/supabase-js';
import '../src/env.js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in the project .env file.');
  process.exit(1);
}

if (key.startsWith('sb_publishable_')) {
  console.error('SUPABASE_SERVICE_ROLE_KEY holds a publishable key (sb_publishable_...).');
  console.error('Replace it with the secret key (sb_secret_...) or the legacy service_role JWT.');
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const tables = ['products', 'cafe_tables', 'orders', 'stock_movements', 'employees', 'users'];
let failed = false;

for (const table of tables) {
  const { data, error } = await supabase.from(table).select('id').limit(1);
  if (error) {
    failed = true;
    console.log(`FAIL  ${table.padEnd(16)} ${error.code}: ${error.message}`);
  } else {
    console.log(`OK    ${table.padEnd(16)} reachable (${data.length} row(s) in sample)`);
  }
}

const rpcChecks = [
  ['create_order', { p_customer: '', p_table: '', p_items: [] }],
  ['record_stock_movement', { p_product_id: '', p_type: '', p_quantity: 0, p_note: '' }],
];

for (const [name, args] of rpcChecks) {
  const { error } = await supabase.rpc(name, args);
  if (!error || error.code === 'PGRST202') {
    failed = true;
    console.log(`FAIL  rpc ${name} ${error ? error.code + ': ' + error.message : 'unexpectedly succeeded'}`);
  } else {
    // A validation error from the function itself proves it exists and is executable.
    console.log(`OK    rpc ${name.padEnd(22)} exists (${error.code}: ${error.message})`);
  }
}

process.exit(failed ? 1 : 0);
