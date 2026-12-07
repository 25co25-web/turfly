-- TURFLY: run this whole file once in Supabase > SQL Editor.
create table profiles(
  id uuid primary key references auth.users on delete cascade,
  full_name text, phone text, email text,
  role text not null default 'customer' check (role in ('customer','owner','admin')),
  created_at timestamptz default now());

create table turfs(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  name text not null, description text, address text, location text not null,
  sport text not null check (sport in ('Football','Cricket','Basketball','Badminton','Volleyball')),
  price numeric not null check (price > 0), facilities text,
  open_hour int not null check (open_hour between 0 and 23),
  close_hour int not null check (close_hour between 1 and 24),
  image_url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  active boolean not null default true,
  created_at timestamptz default now(),
  check (close_hour > open_hour));

create table bookings(
  id uuid primary key default gen_random_uuid(),
  turf_id uuid not null references turfs(id) on delete cascade,
  customer_id uuid not null references profiles(id) on delete cascade,
  customer_name text, customer_phone text,
  booking_date date not null, start_hour int not null, amount numeric not null,
  status text not null default 'confirmed' check (status in ('confirmed','cancelled')),
  created_at timestamptz default now());
-- DUPLICATE PREVENTION: only one confirmed booking per turf/date/hour
create unique index one_booking_per_slot on bookings(turf_id, booking_date, start_hour) where status = 'confirmed';

create table blocked_slots(
  id uuid primary key default gen_random_uuid(),
  turf_id uuid not null references turfs(id) on delete cascade,
  slot_date date not null, start_hour int not null,
  unique (turf_id, slot_date, start_hour));

-- Helpers
create function is_admin() returns boolean language sql security definer stable set search_path=public as
$$ select exists(select 1 from profiles where id = auth.uid() and role = 'admin') $$;

create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into profiles(id, full_name, phone, email, role) values(new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'phone', new.email,
    case when new.raw_user_meta_data->>'role' = 'owner' then 'owner' else 'customer' end);  -- admin can never self-register
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function guard_turf() returns trigger language plpgsql as $$
begin
  if not is_admin() then new.status := old.status; new.owner_id := old.owner_id; end if;  -- owners cannot self-approve
  return new;
end $$;
create trigger turf_guard before update on turfs for each row execute function guard_turf();

-- Booking functions
create function taken_slots(p_turf uuid, p_date date) returns table(hour int) language sql security definer set search_path=public as $$
  select start_hour from bookings where turf_id = p_turf and booking_date = p_date and status = 'confirmed'
  union select start_hour from blocked_slots where turf_id = p_turf and slot_date = p_date $$;

create function book_slot(p_turf uuid, p_date date, p_hour int) returns uuid language plpgsql security definer set search_path=public as $$
declare t turfs; p profiles; bid uuid;
begin
  select * into p from profiles where id = auth.uid();
  if p.role is distinct from 'customer' then raise exception 'Only customers can book'; end if;
  select * into t from turfs where id = p_turf and status = 'approved' and active;
  if not found then raise exception 'Turf not available'; end if;
  if p_hour < t.open_hour or p_hour >= t.close_hour then raise exception 'Outside operating hours'; end if;
  if (p_date + make_interval(hours => p_hour)) < (now() at time zone 'Asia/Kolkata') then raise exception 'Slot is in the past'; end if;
  if exists(select 1 from blocked_slots where turf_id = p_turf and slot_date = p_date and start_hour = p_hour) then raise exception 'Slot is blocked by owner'; end if;
  insert into bookings(turf_id, customer_id, customer_name, customer_phone, booking_date, start_hour, amount)
    values(p_turf, auth.uid(), p.full_name, p.phone, p_date, p_hour, t.price) returning id into bid;
  return bid;
exception when unique_violation then raise exception 'Sorry, this slot was just booked by someone else';
end $$;

-- Rule: cancellation allowed up to 2 hours before start
create function cancel_booking(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare b bookings;
begin
  select * into b from bookings where id = p_id and customer_id = auth.uid() and status = 'confirmed';
  if not found then raise exception 'Booking not found'; end if;
  if (b.booking_date + make_interval(hours => b.start_hour)) < (now() at time zone 'Asia/Kolkata') + interval '2 hours' then
    raise exception 'Cancellation allowed only up to 2 hours before the slot'; end if;
  update bookings set status = 'cancelled' where id = p_id;  -- releases the slot
end $$;

-- Row Level Security
alter table profiles enable row level security;
alter table turfs enable row level security;
alter table bookings enable row level security;
alter table blocked_slots enable row level security;

create policy "profile read" on profiles for select using (id = auth.uid() or is_admin());

create policy "turf read" on turfs for select using ((status = 'approved' and active) or owner_id = auth.uid() or is_admin());
create policy "turf insert" on turfs for insert with check (owner_id = auth.uid() and status = 'pending' and exists(select 1 from profiles where id = auth.uid() and role = 'owner'));
create policy "turf update" on turfs for update using (owner_id = auth.uid() or is_admin());
create policy "turf delete" on turfs for delete using (is_admin());

create policy "booking read" on bookings for select using (customer_id = auth.uid() or is_admin()
  or exists(select 1 from turfs where turfs.id = bookings.turf_id and turfs.owner_id = auth.uid()));
-- no insert/update policies: bookings change only through book_slot / cancel_booking

create policy "block read" on blocked_slots for select using (exists(select 1 from turfs where id = turf_id and (owner_id = auth.uid() or is_admin())));
create policy "block insert" on blocked_slots for insert with check (exists(select 1 from turfs where id = turf_id and owner_id = auth.uid()));
create policy "block delete" on blocked_slots for delete using (exists(select 1 from turfs where id = turf_id and owner_id = auth.uid()));

-- Storage for turf images
insert into storage.buckets(id, name, public) values('turf-images','turf-images',true) on conflict do nothing;
create policy "img read" on storage.objects for select using (bucket_id = 'turf-images');
create policy "img upload" on storage.objects for insert to authenticated with check (bucket_id = 'turf-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- ADMIN: register normally on the site, then run this once with your email:
-- update profiles set role = 'admin' where email = 'your-admin@email.com';

-- Hardening (function permissions)
alter function guard_turf() set search_path = public;
revoke execute on function handle_new_user() from public, anon, authenticated;
revoke execute on function guard_turf() from public, anon, authenticated;
revoke execute on function book_slot(uuid, date, int) from public, anon;
revoke execute on function cancel_booking(uuid) from public, anon;
revoke execute on function taken_slots(uuid, date) from public, anon;
grant execute on function book_slot(uuid, date, int) to authenticated;
grant execute on function cancel_booking(uuid) to authenticated;
grant execute on function taken_slots(uuid, date) to authenticated;
grant execute on function is_admin() to anon, authenticated;

-- Table permissions for the Data API (RLS still decides which rows are visible)
revoke all on profiles, turfs, bookings, blocked_slots from anon, authenticated;
grant select on turfs to anon;
grant select on profiles, bookings to authenticated;
grant select, insert, update, delete on turfs to authenticated;
grant select, insert, delete on blocked_slots to authenticated;

-- v5 features: Google Maps link, ratings & reviews, live availability for visitors
alter table turfs add column map_url text;
create table reviews(
  id uuid primary key default gen_random_uuid(),
  turf_id uuid not null references turfs(id) on delete cascade,
  customer_id uuid not null references profiles(id) on delete cascade,
  customer_name text,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz default now(),
  unique (turf_id, customer_id));
alter table reviews enable row level security;
create policy "review read" on reviews for select using (true);
revoke all on reviews from anon, authenticated;
grant select on reviews to anon, authenticated;
create function add_review(p_turf uuid, p_rating int, p_comment text) returns void language plpgsql security definer set search_path=public as $$
declare p profiles;
begin
  select * into p from profiles where id = auth.uid();
  if p.role is distinct from 'customer' then raise exception 'Only customers can review'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'Rating must be 1 to 5'; end if;
  if not exists(select 1 from bookings where turf_id = p_turf and customer_id = auth.uid() and status = 'confirmed') then
    raise exception 'Book this turf first to leave a review'; end if;
  insert into reviews(turf_id, customer_id, customer_name, rating, comment)
    values(p_turf, auth.uid(), p.full_name, p_rating, left(p_comment, 500))
  on conflict (turf_id, customer_id) do update set rating = excluded.rating, comment = excluded.comment, created_at = now();
end $$;
revoke execute on function add_review(uuid, int, text) from public, anon;
grant execute on function add_review(uuid, int, text) to authenticated;
grant execute on function taken_slots(uuid, date) to anon;
