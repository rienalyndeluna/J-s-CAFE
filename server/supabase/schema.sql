create table if not exists public.products (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  category text not null,
  price numeric(12, 2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  unit text not null default 'pcs',
  low_stock_at integer not null default 10 check (low_stock_at >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cafe_tables (
  id text primary key default gen_random_uuid()::text,
  name text not null unique,
  area text not null default 'Inside',
  seats integer not null default 4 check (seats >= 1),
  seating text not null default '',
  status text not null default 'Available' check (status in ('Available', 'Occupied', 'Reserved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id text primary key default gen_random_uuid()::text,
  customer text not null default 'Walk-in',
  "table" text not null default 'Takeout',
  items jsonb not null default '[]'::jsonb,
  total numeric(12, 2) not null check (total >= 0),
  status text not null default 'Pending' check (status in ('Pending', 'Served', 'Cancelled')),
  payment_status text not null default 'Unpaid' check (payment_status in ('Unpaid', 'Paid')),
  payment_method text check (payment_method is null or payment_method in ('Cash', 'Card', 'E-wallet', 'Other')),
  order_type text not null default 'Dine-in' check (order_type in ('Dine-in', 'Takeout', 'Delivery')),
  delivery_address text,
  delivery_phone text,
  delivery_rider text,
  delivery_fee numeric(12, 2) not null default 0 check (delivery_fee >= 0),
  delivery_notes text not null default '',
  delivery_status text check (delivery_status is null or delivery_status in ('Preparing', 'On the way', 'Delivered', 'Failed', 'Cancelled')),
  order_date date not null default ((now() at time zone 'Asia/Manila')::date),
  daily_number integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Additive migration for databases created before these columns existed.
alter table public.orders add column if not exists order_type text not null default 'Dine-in';
alter table public.orders add column if not exists delivery_address text;
alter table public.orders add column if not exists delivery_phone text;
alter table public.orders add column if not exists delivery_rider text;
alter table public.orders add column if not exists delivery_fee numeric(12, 2) not null default 0;
alter table public.orders add column if not exists delivery_notes text not null default '';
alter table public.orders add column if not exists delivery_status text;
alter table public.orders add column if not exists order_date date;
alter table public.orders add column if not exists daily_number integer;

update public.orders
set order_date = (created_at at time zone 'Asia/Manila')::date
where order_date is null;

with numbered as (
  select id, row_number() over (partition by order_date order by created_at, id)::integer as number
  from public.orders
  where daily_number is null
)
update public.orders as orders
set daily_number = numbered.number
from numbered
where orders.id = numbered.id;

alter table public.orders alter column order_date set default ((now() at time zone 'Asia/Manila')::date);
alter table public.orders alter column order_date set not null;
alter table public.orders alter column daily_number set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'orders_order_type_check') then
    alter table public.orders add constraint orders_order_type_check check (order_type in ('Dine-in', 'Takeout', 'Delivery'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_delivery_fee_check') then
    alter table public.orders add constraint orders_delivery_fee_check check (delivery_fee >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'orders_delivery_status_check') then
    alter table public.orders add constraint orders_delivery_status_check check (delivery_status is null or delivery_status in ('Preparing', 'On the way', 'Delivered', 'Failed', 'Cancelled'));
  end if;
end $$;

create table if not exists public.stock_movements (
  id text primary key default gen_random_uuid()::text,
  product_id text not null,
  item text not null,
  type text not null check (type in ('Stock-in', 'Deduction', 'Adjustment')),
  quantity integer not null check (quantity > 0),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.employees (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  email text not null unique,
  role text not null default 'Cashier' check (role in ('Cashier', 'Barista', 'Manager', 'Admin')),
  status text not null default 'Active' check (status in ('Active', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.users (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null default 'Admin' check (role in ('Admin', 'Manager', 'Cashier')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shifts (
  id text primary key default gen_random_uuid()::text,
  employee_id text not null references public.employees(id) on delete cascade,
  shift_date date not null,
  shift_type text not null check (shift_type in ('Day', 'Night')),
  start_time time not null default '06:00',
  end_time time not null default '14:00',
  status text not null default 'Scheduled' check (status in ('Scheduled', 'Completed', 'Missed', 'Cancelled')),
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_active_name_idx on public.products (active, name);
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create unique index if not exists orders_daily_number_idx on public.orders (order_date, daily_number);
create index if not exists stock_movements_created_at_idx on public.stock_movements (created_at desc);
create index if not exists shifts_date_idx on public.shifts (shift_date);
create index if not exists shifts_employee_idx on public.shifts (employee_id, shift_date);

alter table public.products enable row level security;
alter table public.cafe_tables enable row level security;
alter table public.orders enable row level security;
alter table public.stock_movements enable row level security;
alter table public.employees enable row level security;
alter table public.users enable row level security;
alter table public.shifts enable row level security;

drop function if exists public.create_order(text, text, jsonb);

create or replace function public.create_order(
  p_customer text,
  p_table text,
  p_items jsonb,
  p_order_type text default 'Dine-in',
  p_delivery_address text default null,
  p_delivery_phone text default null,
  p_delivery_rider text default null,
  p_delivery_fee numeric default 0,
  p_delivery_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_order_id text := gen_random_uuid()::text;
  v_now timestamptz := now();
  v_today date := (now() at time zone 'Asia/Manila')::date;
  v_line record;
  v_product public.products%rowtype;
  v_cafe_table public.cafe_tables%rowtype;
  v_items jsonb := '[]'::jsonb;
  v_total numeric(12, 2) := 0;
  v_type text := coalesce(nullif(trim(p_order_type), ''), 'Dine-in');
  v_table text := coalesce(nullif(trim(p_table), ''), 'Takeout');
  v_fee numeric(12, 2) := greatest(coalesce(p_delivery_fee, 0), 0);
  v_number integer;
  v_delivery_status text;
begin
  if v_type not in ('Dine-in', 'Takeout', 'Delivery') then
    raise exception using errcode = '22023', message = 'Choose a valid order type.';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception using errcode = '22023', message = 'Add at least one item to the order.';
  end if;
  if v_type = 'Delivery' and coalesce(nullif(trim(p_delivery_address), ''), '') = '' then
    raise exception using errcode = '22023', message = 'A delivery address is required for delivery orders.';
  end if;

  perform pg_advisory_xact_lock(918273645);
  select coalesce(max(daily_number), 0) + 1 into v_number
  from public.orders
  where order_date = v_today;

  if v_type = 'Delivery' then
    v_table := 'Delivery';
    v_delivery_status := 'Preparing';
  elsif v_type = 'Takeout' then
    v_table := 'Takeout';
  else
    select * into v_cafe_table
    from public.cafe_tables
    where name = v_table
    for update;
    if not found or v_cafe_table.status <> 'Available' then
      raise exception using errcode = 'P0001', message = 'That table is no longer available. Refresh tables and choose another one.';
    end if;
  end if;

  for v_line in
    select product, quantity
    from jsonb_to_recordset(p_items) as line(product text, quantity integer)
  loop
    if v_line.product is null or v_line.quantity is null or v_line.quantity < 1 then
      raise exception using errcode = '22023', message = 'Each order item needs a product and a positive whole-number quantity.';
    end if;

    select * into v_product
    from public.products
    where id = v_line.product and active = true
    for update;

    if not found or v_product.stock < v_line.quantity then
      raise exception using errcode = 'P0001', message = 'An item is out of stock or no longer available. Refresh inventory and try again.';
    end if;

    update public.products
    set stock = stock - v_line.quantity, updated_at = v_now
    where id = v_product.id;

    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'product', v_product.id,
      'name', v_product.name,
      'quantity', v_line.quantity,
      'price', v_product.price
    ));
    v_total := v_total + v_product.price * v_line.quantity;
  end loop;

  if v_type = 'Delivery' then
    v_total := v_total + v_fee;
  end if;

  insert into public.orders (id, customer, "table", items, total, status, payment_status, payment_method,
    order_type, delivery_address, delivery_phone, delivery_rider, delivery_fee, delivery_notes, delivery_status,
    order_date, daily_number, created_at, updated_at)
  values (v_order_id, coalesce(nullif(trim(p_customer), ''), 'Walk-in'), v_table, v_items, v_total,
          'Pending', 'Unpaid', null,
          v_type, nullif(trim(p_delivery_address), ''), nullif(trim(p_delivery_phone), ''),
          nullif(trim(p_delivery_rider), ''), case when v_type = 'Delivery' then v_fee else 0 end,
          coalesce(p_delivery_notes, ''), v_delivery_status, v_today, v_number, v_now, v_now);

  insert into public.stock_movements (product_id, item, type, quantity, note, created_at, updated_at)
  select entry->>'product', entry->>'name', 'Deduction', (entry->>'quantity')::integer,
         'Order ID No.' || v_number, v_now, v_now
  from jsonb_array_elements(v_items) as entry;

  if v_type = 'Dine-in' and v_table <> 'Takeout' then
    update public.cafe_tables
    set status = 'Occupied', updated_at = v_now
    where id = v_cafe_table.id;
  end if;

  return jsonb_build_object(
    'id', v_order_id,
    'customer', coalesce(nullif(trim(p_customer), ''), 'Walk-in'),
    'table', v_table,
    'items', v_items,
    'total', v_total,
    'status', 'Pending',
    'payment_status', 'Unpaid',
    'payment_method', null,
    'order_type', v_type,
    'delivery_address', nullif(trim(p_delivery_address), ''),
    'delivery_phone', nullif(trim(p_delivery_phone), ''),
    'delivery_rider', nullif(trim(p_delivery_rider), ''),
    'delivery_fee', case when v_type = 'Delivery' then v_fee else 0 end,
    'delivery_notes', coalesce(p_delivery_notes, ''),
    'delivery_status', v_delivery_status,
    'order_date', v_today,
    'daily_number', v_number,
    'created_at', v_now,
    'updated_at', v_now
  );
end;
$$;

create or replace function public.record_stock_movement(
  p_product_id text,
  p_type text,
  p_quantity integer,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_product public.products%rowtype;
  v_delta integer;
  v_now timestamptz := now();
  v_movement_id text := gen_random_uuid()::text;
begin
  if p_type not in ('Stock-in', 'Adjustment') or p_quantity is null or p_quantity < 1 then
    raise exception using errcode = '22023', message = 'Provide a valid movement type and positive whole-number quantity.';
  end if;

  v_delta := case when p_type = 'Stock-in' then p_quantity else -p_quantity end;

  select * into v_product
  from public.products
  where id = p_product_id
  for update;

  if not found or v_product.stock + v_delta < 0 then
    raise exception using errcode = 'P0001', message = 'Product not found or adjustment would make stock negative.';
  end if;

  update public.products
  set stock = stock + v_delta, updated_at = v_now
  where id = p_product_id
  returning * into v_product;

  insert into public.stock_movements (id, product_id, item, type, quantity, note, created_at, updated_at)
  values (v_movement_id, v_product.id, v_product.name, p_type, p_quantity, coalesce(p_note, ''), v_now, v_now);

  return jsonb_build_object(
    'product', jsonb_build_object('id', v_product.id, 'stock', v_product.stock),
    'movement', jsonb_build_object(
      'id', v_movement_id,
      'product_id', v_product.id,
      'item', v_product.name,
      'type', p_type,
      'quantity', p_quantity,
      'note', coalesce(p_note, ''),
      'created_at', v_now,
      'updated_at', v_now
    )
  );
end;
$$;

revoke all on function public.create_order(text, text, jsonb, text, text, text, text, numeric, text) from public, anon, authenticated;
revoke all on function public.record_stock_movement(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.create_order(text, text, jsonb, text, text, text, text, numeric, text) to service_role;
grant execute on function public.record_stock_movement(text, text, integer, text) to service_role;

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
