import { createAdminClient } from '@/lib/supabase/admin'
import type { CatalogUpdate } from '@/lib/catalog-updates'
import { collectPages } from '@/lib/price-table'
import PreviewPrices, { type PreviewRow } from './PreviewPrices'

export default async function CatalogPreview({ update }: { update: CatalogUpdate }) {
  const db = createAdminClient({ noStore: true }) as any
  const read = (id: string) => collectPages<PreviewRow>((from, to) => db.from('global_lens_offers')
    .select(`id,raw_label,base_price,sale_unit:features->>sale_unit,family:global_lens_families!inner(nome,version_id),
      links:global_offer_treatments_compatibility(price_mode,special_price,treatment:global_treatments(nome))`)
    .eq('family.version_id', id).order('id').range(from, to))
  try {
    const [current, latest] = await Promise.all([read(update.current.id), read(update.latest.id)])
    return <PreviewPrices current={current} latest={latest} update={update} />
  } catch (error) {
    console.error('Erro ao consultar preços da prévia', error)
    return <p role="alert">Não foi possível consultar os preços. Atualize a página para tentar novamente.</p>
  }
}
