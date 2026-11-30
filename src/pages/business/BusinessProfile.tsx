import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useBusiness } from '@/components/business/BrandContext';
import { PageHeader, Panel, Field, StatusBadge, LoadingRows, errorMessage } from '@/components/business/ui';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { INDUSTRIES, formatDate } from '@/lib/business';
import { isSafeUrl } from '@/lib/safeUrl';
import { safeFileName } from '@/hooks/useBusinessData';

type Socials = { facebook?: string; instagram?: string; x?: string; linkedin?: string; tiktok?: string };

const BusinessProfile = () => {
  const { brand, canManage } = useBusiness();
  const { user } = useAuth();
  const qc = useQueryClient();

  const details = useQuery({
    queryKey: ['biz', 'details', brand.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('brand_business_details').select('*').eq('brand_id', brand.id).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const [form, setForm] = useState({ brand_name: '', brand_description: '', industry: '', website_url: '', logo_url: '' });
  const [d, setD] = useState({ legal_name: '', contact_name: '', business_email: '', phone: '', address: '', registration_number: '' });
  const [socials, setSocials] = useState<Socials>({});

  useEffect(() => {
    setForm({ brand_name: brand.brand_name ?? '', brand_description: brand.brand_description ?? '', industry: brand.industry ?? '', website_url: brand.website_url ?? '', logo_url: brand.logo_url ?? brand.brand_logo_url ?? '' });
  }, [brand]);
  useEffect(() => {
    const x = details.data;
    setD({ legal_name: x?.legal_name ?? '', contact_name: x?.contact_name ?? '', business_email: x?.business_email ?? '', phone: x?.phone ?? '', address: x?.address ?? '', registration_number: x?.registration_number ?? '' });
    setSocials((x?.social_links as Socials) ?? {});
  }, [details.data]);

  const save = useMutation({
    mutationFn: async () => {
      if (!form.brand_name.trim()) throw new Error('Brand name is required');
      if (form.website_url && !isSafeUrl(form.website_url)) throw new Error('Website must start with https://');
      if (d.business_email && !/^\S+@\S+\.\S+$/.test(d.business_email)) throw new Error('Enter a valid business email');
      for (const v of Object.values(socials)) if (v && !isSafeUrl(v)) throw new Error('Social links must start with https://');
      const b = await supabase.from('brands').update({
        brand_name: form.brand_name.trim(), brand_description: form.brand_description || null, industry: form.industry || null,
        website_url: form.website_url || null, logo_url: form.logo_url || null,
      }).eq('id', brand.id);
      if (b.error) throw b.error;
      const r = await supabase.from('brand_business_details').upsert({ brand_id: brand.id, ...d, social_links: socials });
      if (r.error) throw r.error;
    },
    onSuccess: () => { toast.success('Business profile saved'); qc.invalidateQueries({ queryKey: ['business-brands'] }); qc.invalidateQueries({ queryKey: ['biz', 'details', brand.id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const submit = useMutation({
    mutationFn: async () => {
      await save.mutateAsync();
      const { error } = await supabase.rpc('business_submit_for_verification', { _brand_id: brand.id });
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Submitted for verification'); qc.invalidateQueries({ queryKey: ['biz', 'details', brand.id] }); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const uploadLogo = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith('image/')) return toast.error('Choose an image file');
    const path = `${user.id}/brand-logo/${Date.now()}-${safeFileName(file.name)}`;
    const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: false, contentType: file.type });
    if (error) return toast.error(errorMessage(error));
    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    setForm((f) => ({ ...f, logo_url: data.publicUrl }));
    toast.success('Logo uploaded. Save to keep it.');
  };

  if (details.isLoading) return <LoadingRows rows={6} />;
  const disabled = !canManage;
  const submitted = details.data?.submitted_for_review_at;

  return (
    <div>
      <PageHeader title="My Business Profile" description="This information is reviewed by MIJEDU before commercial privileges are granted."
        actions={<StatusBadge status={brand.business_status} />} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Public brand details">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              {form.logo_url ? <img src={form.logo_url} alt="Company logo" className="h-14 w-14 rounded-md object-cover border border-border" />
                : <div className="h-14 w-14 rounded-md bg-muted" />}
              <label className="text-sm text-primary cursor-pointer">
                <input type="file" accept="image/*" className="sr-only" disabled={disabled} onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])} />
                Upload company logo
              </label>
            </div>
            <Field label="Brand name" htmlFor="bn"><Input id="bn" value={form.brand_name} disabled={disabled} onChange={(e) => setForm({ ...form, brand_name: e.target.value })} /></Field>
            <Field label="Industry / category">
              <Select value={form.industry} onValueChange={(v) => setForm({ ...form, industry: v })} disabled={disabled}>
                <SelectTrigger aria-label="Industry"><SelectValue placeholder="Choose industry" /></SelectTrigger>
                <SelectContent>{INDUSTRIES.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Company description" htmlFor="bd"><Textarea id="bd" rows={4} value={form.brand_description} disabled={disabled} onChange={(e) => setForm({ ...form, brand_description: e.target.value })} /></Field>
            <Field label="Website" htmlFor="ws"><Input id="ws" placeholder="https://" value={form.website_url} disabled={disabled} onChange={(e) => setForm({ ...form, website_url: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-3">
              {(['facebook', 'instagram', 'x', 'linkedin', 'tiktok'] as const).map((k) => (
                <Field key={k} label={k === 'x' ? 'X (Twitter)' : k[0].toUpperCase() + k.slice(1)} htmlFor={`s-${k}`}>
                  <Input id={`s-${k}`} placeholder="https://" value={socials[k] ?? ''} disabled={disabled} onChange={(e) => setSocials({ ...socials, [k]: e.target.value })} />
                </Field>
              ))}
            </div>
          </div>
        </Panel>
        <Panel title="Private verification details">
          <p className="text-xs text-muted-foreground mb-4">Only your team and MIJEDU administrators can see these details.</p>
          <div className="space-y-4">
            <Field label="Registered company / organisation name" htmlFor="ln"><Input id="ln" value={d.legal_name} disabled={disabled} onChange={(e) => setD({ ...d, legal_name: e.target.value })} /></Field>
            <Field label="Contact person's name" htmlFor="cn"><Input id="cn" value={d.contact_name} disabled={disabled} onChange={(e) => setD({ ...d, contact_name: e.target.value })} /></Field>
            <Field label="Official business email" htmlFor="be"><Input id="be" type="email" value={d.business_email} disabled={disabled} onChange={(e) => setD({ ...d, business_email: e.target.value })} /></Field>
            <Field label="Telephone number" htmlFor="ph"><Input id="ph" type="tel" value={d.phone} disabled={disabled} onChange={(e) => setD({ ...d, phone: e.target.value })} /></Field>
            <Field label="Physical business address" htmlFor="ad"><Textarea id="ad" rows={2} value={d.address} disabled={disabled} onChange={(e) => setD({ ...d, address: e.target.value })} /></Field>
            <Field label="Registration / verification number" htmlFor="rn" hint="Business registration, tax or licence number where applicable."><Input id="rn" value={d.registration_number} disabled={disabled} onChange={(e) => setD({ ...d, registration_number: e.target.value })} /></Field>
          </div>
        </Panel>
      </div>
      {canManage && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save profile'}</Button>
          {brand.business_status === 'pending_verification' && (
            <Button variant="outline" onClick={() => submit.mutate()} disabled={submit.isPending}>
              {submitted ? 'Resubmit for verification' : 'Submit for verification'}
            </Button>
          )}
          {submitted && <span className="text-xs text-muted-foreground">Last submitted {formatDate(submitted)}</span>}
        </div>
      )}
    </div>
  );
};

export default BusinessProfile;
