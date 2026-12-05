import { useMemo, useState } from 'react';
import { NavLink, Outlet, Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard, Building2, Handshake, Store, Megaphone, Users, CalendarDays, BarChart3,
  Receipt, FileSignature, Bell, LifeBuoy, Package, Menu, ArrowLeft,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BusinessContext, type BrandRow } from '@/components/business/BrandContext';
import { StatusBadge, LoadingRows, EmptyState } from '@/components/business/ui';
import { cn } from '@/lib/utils';
import BusinessAccountEntry from '@/components/business/BusinessAccountEntry';

const NAV = [
  { to: '/business', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/business/profile', label: 'My Business Profile', icon: Building2 },
  { to: '/business/partnership', label: 'Partnership & Membership', icon: Handshake },
  { to: '/business/marketplace', label: 'Advertising Marketplace', icon: Store },
  { to: '/business/campaigns', label: 'Campaign Manager', icon: Megaphone },
  { to: '/business/sponsorships', label: 'Tribe Sponsorships', icon: Users },
  { to: '/business/events', label: 'Campus Events & Activations', icon: CalendarDays },
  { to: '/business/analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { to: '/business/billing', label: 'Invoices & Payments', icon: Receipt },
  { to: '/business/contracts', label: 'Contracts & Agreements', icon: FileSignature },
  { to: '/business/products', label: 'Products & Promotions', icon: Package },
  { to: '/business/notifications', label: 'Notifications', icon: Bell },
  { to: '/support', label: 'Support', icon: LifeBuoy },
];

const NavList = ({ onNavigate }: { onNavigate?: () => void }) => {
  const [params] = useSearchParams();
  const brandParam = params.get('brand');
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={brandParam && to.startsWith('/business') ? `${to}?brand=${brandParam}` : to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) => cn(
            'flex items-center gap-2.5 rounded-md px-3 min-h-[44px] text-sm transition-colors',
            isActive ? 'bg-primary/10 text-primary font-medium' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
};

const BusinessPortalLayout = () => {
  const { user, isSuperAdmin, isLoading: authLoading } = useAuth();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['business-brands', user?.id, isSuperAdmin],
    enabled: !!user,
    queryFn: async () => {
      if (!user) throw new Error('Sign in first');
      const [owned, memberships] = await Promise.all([
        supabase.from('brands').select('*').eq('user_id', user.id),
        supabase.from('entity_members').select('entity_id, entity_type, team_role').in('entity_type', ['brand','page']).eq('user_id', user.id),
      ]);
      if (owned.error) throw owned.error;
      if (memberships.error) throw memberships.error;
      const memberIds = (memberships.data ?? []).map((m) => m.entity_id).filter((id) => !(owned.data ?? []).some((b) => b.id === id));
      let memberBrands: BrandRow[] = [];
      if (memberIds.length) {
        const { data: mb } = await supabase.from('brands').select('*').or(`id.in.(${memberIds.join(',')}),media_page_id.in.(${memberIds.join(',')})`);
        memberBrands = mb ?? [];
      }
      let all = [...(owned.data ?? []), ...memberBrands];
      if (isSuperAdmin) {
        const { data: every } = await supabase.from('brands').select('*').order('brand_name');
        all = every ?? all;
      }
      const roles = new Map((memberships.data ?? []).map((m) => [m.entity_id, m.team_role]));
      return { brands: all, roles, ownedIds: new Set((owned.data ?? []).map((b) => b.id)) };
    },
  });

  const brandId = params.get('brand');
  const brand = useMemo(() => {
    if (!data?.brands.length) return null;
    return data.brands.find((b) => b.id === brandId) ?? data.brands[0];
  }, [data, brandId]);

  if (authLoading || isLoading) return <div className="p-6 max-w-5xl mx-auto"><LoadingRows rows={5} /></div>;
  if (error) return <div className="p-6"><EmptyState title="Couldn't load your business account" description="Check your connection and try again." /></div>;
  if (!brand) {
    return (
      <div className="min-h-screen bg-background p-6 flex items-center">
        <div className="max-w-md mx-auto w-full">
          <BusinessAccountEntry />
          <EmptyState
            title="Business partnerships"
            description="The Business Portal is for approved brands and organisations. Apply for a business account, and once MIJEDU approves it you can manage partnerships and campaigns here."
            action={<Button asChild><Link to="/portal">Apply for a business account</Link></Button>}
          />
          <div className="text-center mt-4"><Link to="/feed" className="text-sm text-muted-foreground underline">Back to MIJEDU</Link></div>
        </div>
      </div>
    );
  }

  const role = data?.roles.get(brand.media_page_id ?? brand.id);
  const canManage = isSuperAdmin || data?.ownedIds.has(brand.id) || role === 'owner' || role === 'admin' || role === 'editor';
  const selectBrand = (id: string) => setParams((p) => { const n = new URLSearchParams(p); n.set('brand', id); return n; });

  const brandHeader = (
    <div className="px-3 pb-4 mb-3 border-b border-border">
      <div className="flex items-center gap-2.5">
        {brand.logo_url || brand.brand_logo_url ? (
          <img src={brand.logo_url || (brand.brand_logo_url ?? '')} alt="" className="h-9 w-9 rounded-md object-cover border border-border" />
        ) : (
          <div className="h-9 w-9 rounded-md bg-primary/10 text-primary flex items-center justify-center text-sm font-semibold">{brand.brand_name.slice(0, 1)}</div>
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{brand.brand_name}</p>
          <StatusBadge status={brand.business_status} className="mt-0.5" />
        </div>
      </div>
      {(data?.brands ?? []).length > 1 && (
        <Select value={brand.id} onValueChange={selectBrand}>
          <SelectTrigger className="mt-3 h-9 text-xs" aria-label="Switch business"><SelectValue /></SelectTrigger>
          <SelectContent>{(data?.brands ?? []).map((b) => <SelectItem key={b.id} value={b.id}>{b.brand_name}</SelectItem>)}</SelectContent>
        </Select>
      )}
    </div>
  );

  return (
    <BusinessContext.Provider value={{ brand, brands: (data?.brands ?? []), canManage, isSuperAdmin, selectBrand }}>
      <div className="min-h-screen bg-background flex pt-[env(safe-area-inset-top)]">
        <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-border bg-card py-5 px-2 sticky top-0 h-screen overflow-y-auto">
          <Link to="/feed" className="flex items-center gap-1.5 px-3 mb-4 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to MIJEDU
          </Link>
          <p className="px-3 mb-3 text-[11px] font-semibold uppercase tracking-wider text-primary">Business Portal</p>
          {brandHeader}
          <NavList />
        </aside>
        <div className="flex-1 min-w-0">
          <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-border bg-background px-3 h-14">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Open business menu" className="h-11 w-11"><Menu className="h-5 w-5" /></Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 pt-6 px-2 overflow-y-auto">
                <SheetTitle className="px-3 mb-3 text-[11px] font-semibold uppercase tracking-wider text-primary">Business Portal</SheetTitle>
                {brandHeader}
                <NavList onNavigate={() => setOpen(false)} />
                <Link to="/feed" className="flex items-center gap-1.5 px-3 my-4 text-xs text-muted-foreground"><ArrowLeft className="h-3.5 w-3.5" /> Back to MIJEDU</Link>
              </SheetContent>
            </Sheet>
            <p className="text-sm font-semibold truncate">{brand.brand_name}</p>
            <StatusBadge status={brand.business_status} />
          </header>
          <main className="px-4 py-6 sm:px-6 lg:px-8 max-w-6xl mx-auto pb-24">
            <Outlet />
          </main>
        </div>
      </div>
    </BusinessContext.Provider>
  );
};

export default BusinessPortalLayout;
