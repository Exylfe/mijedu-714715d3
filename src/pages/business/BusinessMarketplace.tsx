import { Link } from 'react-router-dom';
import { useBusiness } from '@/components/business/BrandContext';
import { PageHeader, EmptyState, LoadingRows } from '@/components/business/ui';
import { useAdProducts } from '@/hooks/useBusinessData';
import { AD_PRODUCT_TYPES, canTrade, formatMoney } from '@/lib/business';
import { Button } from '@/components/ui/button';

export const ProductGrid = ({ filter }: { filter?: string }) => {
  const { brand } = useBusiness();
  const products = useAdProducts();
  const isPartner = brand.business_status === 'active_partner';
  const list = (products.data ?? []).filter((p) => !filter || p.product_type === filter);
  if (products.isLoading) return <LoadingRows />;
  if (!list.length) return <EmptyState title="No advertising products available yet" description="MIJEDU will publish advertising products here." />;
  const groups = AD_PRODUCT_TYPES.filter((t) => list.some((p) => p.product_type === t.value));
  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <section key={g.value}>
          <h2 className="text-sm font-semibold mb-3">{g.label}</h2>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {list.filter((p) => p.product_type === g.value).map((p) => {
              const locked = p.partner_only && !isPartner;
              return (
                <div key={p.id} className="rounded-lg border border-border bg-card p-4 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold">{p.name}</h3>
                    {p.partner_only && <span className="text-[10px] rounded border border-primary/30 text-primary px-1.5 py-0.5">Partners</span>}
                  </div>
                  {p.description && <p className="text-xs text-muted-foreground mt-1.5">{p.description}</p>}
                  <dl className="mt-3 space-y-1 text-xs">
                    <div className="flex justify-between"><dt className="text-muted-foreground">Price</dt><dd className="font-medium tabular-nums">{p.pricing_mode === 'fixed' ? formatMoney(p.price, p.currency) : 'Quotation'}</dd></div>
                    {p.duration_days && <div className="flex justify-between"><dt className="text-muted-foreground">Duration</dt><dd>{p.duration_days} days</dd></div>}
                    {p.category && <div className="flex justify-between"><dt className="text-muted-foreground">Category</dt><dd>{p.category}</dd></div>}
                    {p.eligibility && <div><dt className="text-muted-foreground">Eligibility</dt><dd>{p.eligibility}</dd></div>}
                  </dl>
                  <div className="mt-auto pt-4">
                    {locked || !canTrade(brand.business_status) ? (
                      <Button size="sm" variant="outline" className="w-full" disabled>{locked ? 'Active partners only' : 'Verification required'}</Button>
                    ) : (
                      <Button size="sm" className="w-full" asChild><Link to={`/business/campaigns/new?product=${p.id}`}>{p.pricing_mode === 'fixed' ? 'Book this placement' : 'Request a quotation'}</Link></Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

const BusinessMarketplace = () => (
  <div>
    <PageHeader title="Advertising Marketplace" description="Every booking is a campaign request that MIJEDU reviews and approves before anything goes live." />
    <ProductGrid />
  </div>
);

export default BusinessMarketplace;
