import { SEED_PRODUCTS } from '../src/shared/seed.js';
import { writeFileSync } from 'node:fs';
const q = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? v : typeof v === 'boolean' ? v : `'${String(v).replace(/'/g, "''")}'`);
const cols = ['id', 'name', 'category', 'price', 'old_price', 'unit', 'stock', 'shape', 'color', 'emoji', 'kind', 'active'];
const rows = SEED_PRODUCTS.map((p) => '(' + cols.map((c) => q(p[c])).join(',') + ')').join(',\n');
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), `insert into public.products (${cols.join(',')}) values\n${rows}\non conflict (id) do nothing;\n`);
console.log(SEED_PRODUCTS.length, 'products -> supabase/seed.sql');
