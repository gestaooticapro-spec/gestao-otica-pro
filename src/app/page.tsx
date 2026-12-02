// Caminho: src/app/page.tsx
import { createAsyncClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
// Importa o helper do admin, que usa o Service Role Client
import { getProfileByAdmin } from '@/lib/supabase/admin' 
import { getStoreModulesForStore } from '@/lib/store-modules.server'
import { isPlatformAdminProfile } from '@/lib/auth/platform-admin'
import { isTowerEnabledForStore, TOWER_USER_ROLE } from '@/lib/auth/tower-portal'

type HomeProfile = {
  role: string | null
  tenant_id: string | null
  store_id: number | null
}

export default async function HomePage() {
  const supabase = await createAsyncClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    // CORREÇÃO: Cast 'as any' para garantir acesso às propriedades role e store_id
    const profile = await getProfileByAdmin(user.id) as HomeProfile | null;

    if (isPlatformAdminProfile(profile)) {
      redirect('/admin/torres')

    } else if (profile?.role === TOWER_USER_ROLE && profile.store_id && profile.tenant_id) {
      const { enabled } = await isTowerEnabledForStore(profile.store_id, profile.tenant_id)
      if (!enabled) {
        await supabase.auth.signOut()
        redirect('/login?error=tower_disabled')
      }
      redirect('/torre/painel')

    } else if (profile?.role === 'admin') {
      const adminStoreId = profile.store_id || 1; 
      redirect(`/dashboard/loja/${adminStoreId}`) 

    } else if (profile?.role === 'manager') {
       if (profile.store_id) {
           redirect(`/dashboard/loja/${profile.store_id}`)
       } else {
           redirect('/dashboard/manager') 
       }
      
    } else if (profile?.role === 'store_operator' && profile.store_id) {
      redirect(`/dashboard/loja/${profile.store_id}`) 
      
    } else if (profile?.role === 'vendedor' && profile.store_id) {
      // Vendedor vai direto para o PDV ou para a home da loja
      const modules = await getStoreModulesForStore(profile.store_id)
      redirect(modules.quickSale ? `/dashboard/loja/${profile.store_id}/pdv-express` : `/dashboard/loja/${profile.store_id}`)
      
    } else {
      // Se for um usuário logado sem perfil válido, desloga
      await supabase.auth.signOut();
      redirect('/login?error=invalid_profile') 
    }
  }

  // Se não houver usuário, vai para o login
  redirect('/login')
}
