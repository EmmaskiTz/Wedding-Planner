// Creates (or resets) an admin operator. Run once on your own machine:
//
//   npm run seed-admin
//
// It asks for the name, phone and a 4 digit PIN. It reads VITE_SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY from .env.local (or the file given with --env, or
// the environment). The service role key never goes into the app or the repo.
//
//   npm run seed-admin:remote     uses .env.remote (the hosted project)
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
const args = process.argv.slice(2);
const envAt = args.indexOf('--env');
const envFile = envAt >= 0 ? args.splice(envAt, 2)[1] : null;
if (envFile) {
  if (!existsSync(envFile)) {
    console.error(`No such file: ${envFile}`);
    process.exit(1);
  }
  loadEnv(envFile);
} else {
  loadEnv('.env.local');
  loadEnv('.env');
}

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.');
  process.exit(1);
}

const rl = createInterface({ input, output });
const name = (args[0] ?? (await rl.question('Admin name: '))).trim();
const phone = (args[1] ?? (await rl.question('Phone (e.g. 0712 345 678): '))).trim();
const pin = (args[2] ?? (await rl.question('4 digit PIN: '))).trim();
rl.close();

// A network or DNS hiccup is retried a few times before giving up.
let res;
for (let attempt = 1; ; attempt++) {
  try {
    res = await fetch(`${url}/rest/v1/rpc/seed_admin`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_name: name, p_phone: phone, p_pin: pin }),
    });
    break;
  } catch (err) {
    const why = err.cause?.code ?? err.message;
    if (attempt >= 4) {
      console.error(`Could not reach ${url} (${why}). Check the internet connection and run it again.`);
      process.exit(1);
    }
    console.log(`Could not reach the server (${why}), trying again...`);
    await new Promise((r) => setTimeout(r, 2000 * attempt));
  }
}
if (!res.ok) {
  console.error('Failed:', res.status, await res.text());
  process.exit(1);
}
console.log(`Admin "${name}" is ready on ${url}. Unlock the app with ${phone} and the PIN.`);
