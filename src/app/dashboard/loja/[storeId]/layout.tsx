import { createAsyncClient } from '@/lib/supabase/server';
import { redirect, notFound } from 'next/navigation';
import SideNav from '@/components/SideNav';
import { getProfileByAdmin } from '@/lib/supabase/admin';
import { createAdminClient } from '@/lib/supabase/admin';
import { ModalsProvider } from '@/lib/contexts/ModalsContext';
import { OperatorLayout } from '@/components/operator-menu';
import DashboardLayoutWrapper from '@/components/dashboard/DashboardLayoutWrapper';
import ManagerLayout from '@/components/manager-menu/ManagerLayout';
import { TabletRedirect } from '@/components/tablet/TabletRedirect';
import { TabletModeButton } from '@/components/tablet/TabletModeButton';
import { StoreModulesProvider } from '@/lib/contexts/StoreModulesContext';
import { TenantFeaturesProvider } from '@/lib/contexts/TenantFeaturesContext';
import { DEFAULT_TENANT_FEATURE_FLAGS } from '@/lib/tenant-features';
import { StoreSettings, getStoreModules } from '@/lib/store-modules';
import { buildManualWhatsAppMessagesSettings } from '@/lib/whatsapp/manual-messages';
import { buildBirthdayGreetingSettings } from '@/lib/whatsapp/birthday-greeting';
import { getStoreLogoPublicUrl } from '@/lib/store-logo';
import BillingStatusBanner from '@/components/billing/BillingStatusBanner';
import { syncStoreWithBillingGateway } from '@/lib/billing/integracao-asaas';
import WhatsAppSoundAlertMonitor from '@/components/whatsapp/WhatsAppSoundAlertMonitor';

type Role = 'admin' | 'manager' | 'store_operator' | 'vendedor' | 'tecnico';
type StoreProfile = {
  role?: string | null;
  store_id?: number | null;
  tenant_id?: string | null;
};
type StoreDataShape = {
  tenant_id?: string | null;
  name?: string | null;
  cnpj?: string | null;
  settings?: unknown;
};

export default async function StoreLayout(
  props: {
    children: React.ReactNode;
    params: Promise<{ storeId: string }>;
  }
) {
  const params = await props.params;

  const {
    children
  } = props;

  const supabase = await createAsyncClient();
  const storeIdParam = parseInt(params.storeId as string, 10);

  if (isNaN(storeIdParam)) return notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return redirect('/login');

  const profile = (await getProfileByAdmin(user.id)) as StoreProfile | null;

  if (!profile || !profile.role) {
    return redirect('/login?error=profile_incomplete');
  }

  const { store_id, role, tenant_id: profileTenantId } = profile;

  if (role === 'tower_user') {
    return redirect('/torre/painel');
  }

  if (role === 'platform_admin') {
    return redirect('/admin/torres');
  }

  const userRole = role as Role;

  const isAuthorized = Boolean(profileTenantId) && (userRole === 'admin' || store_id === storeIdParam);

  if (!isAuthorized) {
    return redirect('/dashboard/manager?error=access_denied');
  }

  const supabaseAdmin = createAdminClient();
  const { data: rawStoreData } = await supabaseAdmin
    .from('stores')
    .select('tenant_id, name, cnpj, settings')
    .eq('id', storeIdParam)
    .single();
  const storeData = rawStoreData as StoreDataShape | null;

  if (!storeData || storeData.tenant_id !== profileTenantId) {
    return redirect('/dashboard/manager?error=access_denied');
  }

  const { data: rawTenantFeatures } = await (supabaseAdmin.from('tenant_feature_settings') as any)
    .select('indicated_by_enabled, daily_closing_email_enabled')
    .eq('tenant_id', profileTenantId)
    .maybeSingle();

  const tenantFeatures = rawTenantFeatures
    ? {
        indicated_by_enabled: rawTenantFeatures.indicated_by_enabled === true,
        daily_closing_email_enabled: rawTenantFeatures.daily_closing_email_enabled === true,
      }
    : { ...DEFAULT_TENANT_FEATURE_FLAGS };

  const storeName = storeData?.name || 'Otica';
  const settings = storeData?.settings;
  const typedSettings = (settings as StoreSettings | null) || null;
  const storeModules = getStoreModules(typedSettings);
  const readyPickupMessageTemplate = buildManualWhatsAppMessagesSettings(
    typedSettings?.whatsapp_manual_messages
  ).ready_for_pickup;
  const birthdayGreetingTemplate = buildBirthdayGreetingSettings(
    typedSettings?.whatsapp_automation?.birthday_greeting
  ).template;
  let logoFile: string | null = null;
  const preSaleAnalysisEnabled = typedSettings?.pre_sale_analysis_enabled === true;
  const deliveryDateEnabled = typedSettings?.delivery_date_enabled !== false;

  if (settings && typeof settings === 'object' && 'logo' in settings) {
    const maybeLogo = (settings as { logo?: unknown }).logo;
    if (typeof maybeLogo === 'string' && maybeLogo.length > 0) {
      logoFile = maybeLogo;
    }
  }

  const logoUrl = getStoreLogoPublicUrl(logoFile);

  try {
    await syncStoreWithBillingGateway({
      id: storeIdParam,
      name: storeName,
      cnpj: storeData?.cnpj || null,
    });
  } catch (error) {
    console.error('[Cobranca] Nao foi possivel sincronizar a loja com o gateway:', error);
  }

  if (userRole === 'store_operator') {
    return (
      <TenantFeaturesProvider features={tenantFeatures} currentUserId={user.id}>
      <StoreModulesProvider externalAssembly={typedSettings?.has_own_lab === false} readyPickupMessageTemplate={readyPickupMessageTemplate} birthdayGreetingTemplate={birthdayGreetingTemplate} modules={storeModules}>
        <ModalsProvider storeId={storeIdParam}>
          <WhatsAppSoundAlertMonitor storeId={storeIdParam} />
          <BillingStatusBanner storeId={storeIdParam} />
          <TabletRedirect storeId={storeIdParam} />
          <TabletModeButton storeId={storeIdParam} />
          <OperatorLayout storeId={storeIdParam} storeName={storeName} logoUrl={logoUrl} preSaleAnalysisEnabled={preSaleAnalysisEnabled} deliveryDateEnabled={deliveryDateEnabled}>
            {children}
          </OperatorLayout>
        </ModalsProvider>
      </StoreModulesProvider>
      </TenantFeaturesProvider>
    );
  }

  if (userRole === 'manager') {
    return (
      <TenantFeaturesProvider features={tenantFeatures} currentUserId={user.id}>
      <StoreModulesProvider externalAssembly={typedSettings?.has_own_lab === false} readyPickupMessageTemplate={readyPickupMessageTemplate} birthdayGreetingTemplate={birthdayGreetingTemplate} modules={storeModules}>
        <ModalsProvider storeId={storeIdParam}>
          <WhatsAppSoundAlertMonitor storeId={storeIdParam} />
          <BillingStatusBanner storeId={storeIdParam} />
          <TabletRedirect storeId={storeIdParam} />
          <TabletModeButton storeId={storeIdParam} />
          <ManagerLayout storeId={storeIdParam} storeName={storeName} logoUrl={logoUrl}>
            {children}
          </ManagerLayout>
        </ModalsProvider>
      </StoreModulesProvider>
      </TenantFeaturesProvider>
    );
  }

  return (
    <TenantFeaturesProvider features={tenantFeatures} currentUserId={user.id}>
    <StoreModulesProvider externalAssembly={typedSettings?.has_own_lab === false} readyPickupMessageTemplate={readyPickupMessageTemplate} modules={storeModules}>
      <ModalsProvider storeId={storeIdParam}>
        <WhatsAppSoundAlertMonitor storeId={storeIdParam} />
        <BillingStatusBanner storeId={storeIdParam} />
        <TabletRedirect storeId={storeIdParam} />
        <TabletModeButton storeId={storeIdParam} />
        <div className="flex w-full h-full overflow-hidden">
          <DashboardLayoutWrapper>
            <div className="flex-shrink-0 h-full relative z-20">
              <SideNav userRole={userRole} storeId={storeIdParam} storeName={storeName} logoUrl={logoUrl} />
            </div>

            <main className="flex-1 overflow-y-auto relative z-10 w-full">{children}</main>
          </DashboardLayoutWrapper>
        </div>
      </ModalsProvider>
    </StoreModulesProvider>
    </TenantFeaturesProvider>
  );
}
