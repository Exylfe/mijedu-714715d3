import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface CampaignStats {
  impressions: number; views: number; clicks: number; unique_reach: number; spend: number;
  by_placement: { placement: string; impressions: number; views: number; clicks: number }[];
  by_university: { university: string; events: number; uniques: number }[];
  daily: { day: string; impressions: number; clicks: number }[];
}

const must = <T,>(r: { data: T | null; error: unknown }) => { if (r.error) throw r.error; return r.data as T; };

export const useCampaigns = (brandId: string) => useQuery({
  queryKey: ['biz', 'campaigns', brandId],
  queryFn: async () => must(await supabase.from('campaigns').select('*, ad_products(name, product_type, category)').eq('brand_id', brandId).order('created_at', { ascending: false })) ?? [],
});

export const usePartnerships = (brandId: string) => useQuery({
  queryKey: ['biz', 'partnerships', brandId],
  queryFn: async () => must(await supabase.from('partnerships').select('*, partnership_plans(*)').eq('brand_id', brandId).order('created_at', { ascending: false })) ?? [],
});

export const usePlans = () => useQuery({
  queryKey: ['biz', 'plans'],
  queryFn: async () => must(await supabase.from('partnership_plans').select('*').eq('is_active', true).order('sort_order')) ?? [],
});

export const useAdProducts = () => useQuery({
  queryKey: ['biz', 'ad-products'],
  queryFn: async () => must(await supabase.from('ad_products').select('*').eq('is_active', true).order('product_type').order('name')) ?? [],
});

export const useInvoices = (brandId: string) => useQuery({
  queryKey: ['biz', 'invoices', brandId],
  queryFn: async () => must(await supabase.from('invoices').select('*, payments(*)').eq('brand_id', brandId).order('created_at', { ascending: false })) ?? [],
});

export const useQuotations = (brandId: string) => useQuery({
  queryKey: ['biz', 'quotations', brandId],
  queryFn: async () => must(await supabase.from('quotations').select('*').eq('brand_id', brandId).order('created_at', { ascending: false })) ?? [],
});

export const useEvents = (brandId: string) => useQuery({
  queryKey: ['biz', 'events', brandId],
  queryFn: async () => must(await supabase.from('campus_event_requests').select('*, tribes(name)').eq('brand_id', brandId).order('created_at', { ascending: false })) ?? [],
});

export const useContracts = (brandId: string) => useQuery({
  queryKey: ['biz', 'contracts', brandId],
  queryFn: async () => must(await supabase.from('contracts').select('*').eq('brand_id', brandId).order('created_at', { ascending: false })) ?? [],
});

export const useExclusivity = (brandId: string) => useQuery({
  queryKey: ['biz', 'exclusivity', brandId],
  queryFn: async () => must(await supabase.from('exclusivity_agreements').select('*, tribes(name)').eq('brand_id', brandId).order('starts_at', { ascending: false })) ?? [],
});

export const useTribes = () => useQuery({
  queryKey: ['biz', 'tribes'],
  staleTime: 10 * 60_000,
  queryFn: async () => must(await supabase.from('tribes').select('id, name, type').eq('is_visible', true).order('name')) ?? [],
});

export const useCampaignStats = (brandId: string, campaignId?: string) => useQuery({
  queryKey: ['biz', 'stats', brandId, campaignId ?? 'all'],
  queryFn: async () => {
    const { data, error } = await supabase.rpc('brand_campaign_stats', { _brand_id: brandId, _campaign_id: campaignId ?? null });
    if (error) throw error;
    return data as unknown as CampaignStats;
  },
});

/** Signed URL for a private business file; links expire after 10 minutes. */
export const openPrivateFile = async (bucket: 'business-contracts' | 'campaign-materials', path: string) => {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 600);
  if (error || !data) throw error ?? new Error('Could not open file');
  window.open(data.signedUrl, '_blank', 'noopener');
};

export const safeFileName = (name: string) => name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(-80);
