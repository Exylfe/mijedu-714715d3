import { Link } from 'react-router-dom';
import { useBusiness } from '@/components/business/BrandContext';
import { PageHeader, Panel, StatCard, StatusBadge, EmptyState, LoadingRows } from '@/components/business/ui';
import { useCampaigns, usePartnerships, useInvoices, useEvents, useExclusivity, useCampaignStats } from '@/hooks/useBusinessData';
import { formatDate, formatMoney, canTrade, statusLabel } from '@/lib/business';
import { Button } from '@/components/ui/button';

const BusinessOverview = () => {
  const { brand } = useBusiness();
  const campaigns = useCampaigns(brand.id);
  const partnerships = usePartnerships(brand.id);
  const invoices = useInvoices(brand.id);
  const events = useEvents(brand.id);
  const exclusivity = useExclusivity(brand.id);
  const stats = useCampaignStats(brand.id);

  const current = partnerships.data?.find((p) => ['active', 'approved', 'applied'].includes(p.status));
  const active = campaigns.data?.filter((c) => c.status === 'active').length ?? 0;
  const payments = (invoices.data ?? []).flatMap((i) => i.payments ?? []).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const upcoming = (events.data ?? []).filter((e) => ['approved', 'scheduled'].includes(e.status));

  return (
    <div>
      <PageHeader title="Overview" description={`Welcome back to the ${brand.brand_name} business account.`}
        actions={canTrade(brand.business_status) ? <Button asChild size="sm"><Link to="/business/campaigns/new">New campaign</Link></Button> : undefined} />

      {!canTrade(brand.business_status) && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-500/10 dark:border-amber-500/30 px-4 py-3 text-sm">
          <p className="font-medium text-amber-900 dark:text-amber-200">Your business is {statusLabel(brand.business_status).toLowerCase()}.</p>
          <p className="text-amber-800 dark:text-amber-300 mt-0.5">
            {brand.business_status === 'pending_verification'
              ? 'Complete your business profile and submit it for verification to unlock campaigns, events and partnerships.'
              : brand.status_reason || 'Contact MIJEDU support for details.'}
          </p>
          {brand.business_status === 'pending_verification' && <Button asChild size="sm" variant="outline" className="mt-2"><Link to="/business/profile">Complete profile</Link></Button>}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <StatCard label="Partnership" value={<StatusBadge status={current?.status ?? brand.business_status} />} hint={current?.partnership_plans?.name ?? 'No plan yet'} />
        <StatCard label="Renewal date" value={formatDate(current?.ends_at)} />
        <StatCard label="Active campaigns" value={active} />
        <StatCard label="Campaign spend (confirmed)" value={stats.data ? formatMoney(stats.data.spend) : '—'} />
        <StatCard label="Impressions" value={stats.data?.impressions ?? '—'} />
        <StatCard label="Verified views" value={stats.data?.views ?? '—'} />
        <StatCard label="Clicks" value={stats.data?.clicks ?? '—'} />
        <StatCard label="Sponsorship agreements" value={exclusivity.data?.filter((e) => e.status === 'approved').length ?? '—'} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Recent campaigns" actions={<Link to="/business/campaigns" className="text-xs text-primary">View all</Link>}>
          {campaigns.isLoading ? <LoadingRows /> : campaigns.data?.length ? (
            <ul className="divide-y divide-border">
              {campaigns.data.slice(0, 5).map((c) => (
                <li key={c.id}><Link to={`/business/campaigns/${c.id}`} className="flex items-center justify-between gap-2 py-2.5 text-sm hover:text-primary">
                  <span className="truncate">{c.name}</span><StatusBadge status={c.status} /></Link></li>
              ))}
            </ul>
          ) : <EmptyState title="No campaigns yet" />}
        </Panel>
        <Panel title="Upcoming campus events" actions={<Link to="/business/events" className="text-xs text-primary">View all</Link>}>
          {events.isLoading ? <LoadingRows /> : upcoming.length ? (
            <ul className="divide-y divide-border">
              {upcoming.slice(0, 5).map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="truncate">{e.title} · {e.tribes?.name ?? 'Any campus'}</span>
                  <span className="text-xs text-muted-foreground">{formatDate(e.scheduled_date)}</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No upcoming events" />}
        </Panel>
        <Panel title="Recent transactions" className="lg:col-span-2" actions={<Link to="/business/billing" className="text-xs text-primary">Billing</Link>}>
          {invoices.isLoading ? <LoadingRows /> : payments.length ? (
            <ul className="divide-y divide-border">
              {payments.slice(0, 5).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <span>{formatDate(p.paid_on ?? p.created_at)} · {statusLabel(p.method)}</span>
                  <span className="flex items-center gap-2 tabular-nums">{formatMoney(p.amount, p.currency)} <StatusBadge status={p.status} /></span>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No transactions yet" />}
        </Panel>
      </div>
    </div>
  );
};

export default BusinessOverview;
