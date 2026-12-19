import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/database.types'
import { createAdminClient } from '@/lib/supabase/admin'

// O contrato geral ainda não inclui o catálogo global. Limite o cliente a estas três tabelas.
type SettingsDatabase = {
  public: {
    Tables: Pick<Database['public']['Tables'], 'tower_devices' | 'tower_settings_links'> & {
      global_catalog_versions: {
        Row: {id:string; laboratorio:string; versao:string; published_at:string|null; status:string}
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: Record<never,never>
    Functions: Record<never,never>
  }
}
export function settingsDatabase() {
  return createAdminClient({noStore:true}) as unknown as SupabaseClient<SettingsDatabase>
}
