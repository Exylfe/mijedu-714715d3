ALTER TABLE public.banners ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL;
ALTER TABLE public.promoted_posts ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS banners_campaign_idx ON public.banners (campaign_id);
CREATE INDEX IF NOT EXISTS promoted_posts_campaign_idx ON public.promoted_posts (campaign_id);