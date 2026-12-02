import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useBusiness } from '@/components/business/BrandContext';
import { PageHeader, Panel, StatusBadge, EmptyState, LoadingRows, errorMessage } from '@/components/business/ui';
import { usePartnerships, usePlans } from '@/hooks/useBusinessData';
import { canTrade, formatDate, formatMoney, statusLabel } from '@/lib/business';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

const BusinessPartnership = () => {
  const { brand, canManage } = useBusiness();
  const plans = usePlans();
  const partnerships = usePartnerships(brand.id);
  const qc = useQueryClient();
  const [applyTo, setApplyTo] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  const open = partnerships.data?.find((p) => ['applied', 'approved', 'active'].includes(p.status));

  const apply = useMutation({
    mutationFn: async () => {
      if (!applyTo) throw new Error('Select a plan first');
      const { error } = await supabase.rpc('business_apply_partnership', { _brand_id: brand.id, _plan_id: applyTo, _notes: notes || null });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Application submitted. MIJEDU will review it.');
      setApplyTo(null); setNotes('');
      qc.invalidateQueries({ queryKey: ['biz', 'partnerships', brand.id] });
      qc.invalidateQueries({ queryKey: ['business-brands'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader title="Partnership & Membership" description="Official MIJEDU partnership plans. Fees and benefits are set by MIJEDU." />

      <Panel title="Your partnership" className="mb-6">
        {partnerships.isLoading ? <LoadingRows rows={1} /> : open ? (
          <div className="grid sm:grid-cols-4 gap-4 text-sm">
            <div><p className="text-xs text-muted-foreground">Plan</p><p className="font-medium">{open.partnership_plans?.name}</p></div>
            <div><p className="text-xs text-muted-foreground">Status</p><StatusBadge status={open.status} /></div>
            <div><p className="text-xs text-muted-foreground">Started</p><p>{formatDate(open.starts_at)}</p></div>
            <div><p className="text-xs text-muted-foreground">Renewal date</p><p>{formatDate(open.ends_at)}</p></div>
            {open.status === 'approved' && <p className="sm:col-span-4 text-xs text-muted-foreground">Approved. Your partnership becomes active once the invoice in Invoices & Payments is paid and confirmed.</p>}
            {open.admin_notes && <p className="sm:col-span-4 text-xs"><span className="text-muted-foreground">MIJEDU note:</span> {open.admin_notes}</p>}
          </div>
        ) : <p className="text-sm text-muted-foreground">You are not an official partner yet.</p>}
      </Panel>

      <h2 className="text-sm font-semibold mb-3">Available plans</h2>
      {plans.isLoading ? <LoadingRows /> : plans.data?.length ? (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {plans.data.map((p) => (
            <div key={p.id} className="rounded-lg border border-border bg-card p-4 flex flex-col">
              <p className="text-[11px] uppercase tracking-wider text-primary font-semibold">{statusLabel(p.tier)}</p>
              <h3 className="text-base font-semibold mt-1">{p.name}</h3>
              {p.description && <p className="text-sm text-muted-foreground mt-1">{p.description}</p>}
              <dl className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-muted-foreground">Joining fee</dt><dd className="tabular-nums">{formatMoney(p.joining_fee, p.currency)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Membership</dt><dd className="tabular-nums">{formatMoney(p.recurring_fee, p.currency)} / {p.billing_period}</dd></div>
                <div className="flex justify-between"><dt className="text-muted-foreground">Duration</dt><dd>{p.duration_months} months</dd></div>
                {Number(p.discount_percent) > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">Advertising discount</dt><dd>{p.discount_percent}%</dd></div>}
              </dl>
              {[['Advertising privileges', p.advertising_privileges], ['Sponsorship opportunities', p.sponsorship_opportunities], ['Campaign benefits', p.campaign_benefits], ['Renewal conditions', p.renewal_conditions]]
                .filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="mt-3 text-xs"><p className="font-medium">{k}</p><p className="text-muted-foreground whitespace-pre-line">{v}</p></div>
                ))}
              <div className="mt-auto pt-4">
                <Button className="w-full" size="sm" disabled={!canManage || !!open || !canTrade(brand.business_status)} onClick={() => setApplyTo(p.id)}>
                  {open?.plan_id === p.id ? 'Your plan' : 'Apply for this plan'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : <EmptyState title="No partnership plans published yet" description="MIJEDU will publish partnership plans here." />}
      {!canTrade(brand.business_status) && <p className="text-xs text-muted-foreground mt-3">Your business must be verified before you can apply.</p>}

      <Dialog open={!!applyTo} onOpenChange={(o) => !o && setApplyTo(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Apply for partnership</DialogTitle></DialogHeader>
          <Textarea placeholder="Anything MIJEDU should know (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} />
          <DialogFooter><Button onClick={() => apply.mutate()} disabled={apply.isPending}>Submit application</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BusinessPartnership;
