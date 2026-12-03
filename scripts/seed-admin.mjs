// Creates (or resets) an admin operator. Run once on your own machine:
//
//   npm run seed-admin
//
// It asks for the name, phone and a 4 digit PIN. It reads VITE_SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY from .env.local (or the environment). The service
// role key never goes into the app or the repo.
import { readFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

function loadEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}
loadEnv('.env.local');
loadEnv('.env');

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.');
  process.exit(1);
}

const rl = createInterface({ input, output });
const name = (process.argv[2] ?? (await rl.question('Admin name: '))).trim();
const phone = (process.argv[3] ?? (await rl.question('Phone (e.g. 0712 345 678): '))).trim();
const pin = (process.argv[4] ?? (await rl.question('4 digit PIN: '))).trim();
rl.close();

const res = await fetch(`${url}/rest/v1/rpc/seed_admin`, {
  method: 'POST',
  headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ p_name: name, p_phone: phone, p_pin: pin }),
});
if (!res.ok) {
  console.error('Failed:', res.status, await res.text());
  process.exit(1);
}
console.log(`Admin "${name}" is ready. Unlock the app with ${phone} and the PIN.`);
