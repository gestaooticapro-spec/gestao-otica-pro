-- Restrições comerciais do fabricante, sem alterar preço, grade ou nome.
update public.global_lens_offers o
set features = coalesce(o.features, '{}'::jsonb) || '{"sale_unit":"pair_only"}'::jsonb
from public.global_lens_families f
join public.global_catalog_versions v on v.id = f.version_id
where o.family_id = f.id
  and v.versao in ('HOYA Novembro 2026', 'HOYA Novembro 2026 com PRO LIFE')
  and (f.nome, o.source_page_reference) in (
    ('Hoyalux iD MySelf', 'HOYA Novembro 2026 p. 22'),
    ('Hoyalux iD MySelf Profile', 'HOYA Novembro 2026 p. 24'),
    ('Hoyalux iD MyStyle V+', 'HOYA Novembro 2026 p. 25')
  )
  and o.features->>'sale_unit' is distinct from 'pair_only';

-- A unidade comercial independe dos olhos informados na receita.
create or replace function public.guard_catalog_pair_only()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  catalog_id text := new.detalhes_avulsos #>> '{catalog_offer,global_offer_id}';
  recommendation_id text := new.detalhes_avulsos #>> '{selected_recommendation,global_offer_id}';
begin
  if (new.unidade = 'Par' and new.quantidade > 0) or
     (catalog_id is null and recommendation_id is null) then
    return new;
  end if;
  if exists (
    select 1 from public.global_lens_offers o
    where o.id in (
      case when catalog_id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then catalog_id::uuid end,
      case when recommendation_id ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then recommendation_id::uuid end
    ) and o.features->>'sale_unit' = 'pair_only'
  ) then
    raise exception 'O laboratório fornece esta lente somente em pares completos.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_catalog_pair_only() from public;
create or replace trigger guard_catalog_pair_only
before insert or update of unidade, quantidade, detalhes_avulsos on public.venda_itens
for each row execute function public.guard_catalog_pair_only();
