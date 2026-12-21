-- Classifica di Massi Run: incolla tutto nel SQL Editor di Supabase e premi "Run".
create table if not exists public.scores (
  key text primary key,            -- nome in minuscolo, un record per giocatore
  name text not null,
  score integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.scores enable row level security;

-- chiunque può leggere la classifica
drop policy if exists "lettura pubblica" on public.scores;
create policy "lettura pubblica" on public.scores for select using (true);
grant select on public.scores to anon;

-- si scrive solo tramite questa funzione, che tiene il punteggio migliore
create or replace function public.submit_score(p_name text, p_score integer)
returns void language plpgsql security definer set search_path = public as $$
declare n text := left(trim(p_name), 16);
begin
  if n = '' or p_score < 0 or p_score > 1000000 then return; end if;
  insert into public.scores(key, name, score) values (lower(n), n, p_score)
  on conflict (key) do update
    set score = greatest(public.scores.score, excluded.score),
        name = excluded.name,
        updated_at = now();
end $$;

grant execute on function public.submit_score(text, integer) to anon;

-- per azzerare la classifica prima della festa:
-- delete from public.scores;
