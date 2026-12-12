-- Market3D: Supabase schema. SQL Editor'ga to'liq tashlab "Run" bosing.
create table if not exists public.products (
  id text primary key,
  name text not null,
  category text not null,
  price integer not null check (price >= 0),
  old_price integer,
  unit text not null default 'dona',
  stock integer not null default 0 check (stock >= 0),
  shape text not null default 'box',
  color text not null default '#3b82f6',
  emoji text not null default '🛒',
  kind text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key,
  code text not null unique,
  customer_name text not null,
  phone text not null,
  address text not null default '',
  delivery_type text not null default 'delivery' check (delivery_type in ('delivery','pickup')),
  payment_method text not null default 'card',
  payment_status text not null default 'pending',
  status text not null default 'new' check (status in ('new','preparing','delivering','done','cancelled')),
  items jsonb not null default '[]'::jsonb,
  subtotal integer not null default 0,
  delivery_fee integer not null default 0,
  total integer not null default 0,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_idx on public.orders (status);

-- Row Level Security
alter table public.products enable row level security;
alter table public.orders enable row level security;

drop policy if exists "products public read" on public.products;
create policy "products public read" on public.products for select to anon, authenticated using (true);
drop policy if exists "products staff write" on public.products;
create policy "products staff write" on public.products for all to authenticated using (true) with check (true);

-- Mijoz (anon) faqat yangi buyurtma yarata oladi; o'qiy olmaydi
drop policy if exists "orders public insert" on public.orders;
create policy "orders public insert" on public.orders for insert to anon, authenticated
  with check (status = 'new' and total >= 0 and char_length(customer_name) between 2 and 80);
drop policy if exists "orders staff all" on public.orders;
create policy "orders staff all" on public.orders for all to authenticated using (true) with check (true);

-- Mijoz buyurtma holatini kod bo'yicha kuzatadi (faqat shu ma'lumotlar)
create or replace function public.get_order_status(p_code text)
returns table (code text, status text, total integer, delivery_type text, created_at timestamptz, updated_at timestamptz)
language sql security definer set search_path = public as $$
  select o.code, o.status, o.total, o.delivery_type, o.created_at, o.updated_at from public.orders o where o.code = p_code limit 1;
$$;
grant execute on function public.get_order_status(text) to anon, authenticated;

-- Buyurtma kelganda zaxirani kamaytirish; bekor qilinganda qaytarish
create or replace function public.apply_order_stock() returns trigger
language plpgsql security definer set search_path = public as $$
declare it jsonb;
begin
  if tg_op = 'INSERT' then
    for it in select * from jsonb_array_elements(new.items) loop
      update public.products set stock = greatest(stock - coalesce((it->>'qty')::int, 0), 0) where id = it->>'id';
    end loop;
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    for it in select * from jsonb_array_elements(new.items) loop
      update public.products set stock = stock + coalesce((it->>'qty')::int, 0) where id = it->>'id';
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists orders_stock on public.orders;
create trigger orders_stock after insert or update on public.orders for each row execute function public.apply_order_stock();

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders for each row execute function public.touch_updated_at();

-- Realtime (CRM yangi buyurtmani darhol ko'radi; do'kon katalog o'zgarishini ko'radi)
do $$ begin
  begin alter publication supabase_realtime add table public.orders; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.products; exception when duplicate_object then null; end;
end $$;
