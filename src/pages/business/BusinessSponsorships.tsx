import { ProductGrid } from './BusinessMarketplace';
import { useBusiness } from '@/components/business/BrandContext';
import { PageHeader, StatusBadge, Panel } from '@/components/business/ui';
import { useExclusivity } from '@/hooks/useBusinessData';
import { formatDate } from '@/lib/business';
export default function BusinessSponsorships(){const {brand}=useBusiness();const q=useExclusivity(brand.id);return <><PageHeader title="Tribe Sponsorships"/><ProductGrid filter="tribe_sponsorship"/>{!!q.data?.length&&<div className="mt-8"><h2 className="text-sm font-semibold mb-3">Your documented sponsorship & exclusivity agreements</h2><div className="space-y-3">{q.data.map(e=><Panel key={e.id} title={e.category} actions={<StatusBadge status={e.status}/>}><p className="text-sm">{e.tribes?.name??'Platform-wide'} · {formatDate(e.starts_at)} – {formatDate(e.ends_at)}</p><p className="text-xs text-muted-foreground mt-2">{e.notes}</p></Panel>)}</div></div>}</>;}
