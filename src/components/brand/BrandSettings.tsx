import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Building2, Save, Image, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';

interface BrandRow {
  id: string;
  required_email_domain: string | null;
}

const BrandSettings = () => {
  const { user, profile, refreshProfile } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [brandRow, setBrandRow] = useState<BrandRow | null>(null);
  const [form, setForm] = useState({
    brand_name: '',
    brand_description: '',
    brand_logo_url: '',
    required_email_domain: '',
  });

  useEffect(() => {
    if (profile) {
      setForm((f) => ({
        ...f,
        brand_name: profile.brand_name || '',
        brand_description: profile.brand_description || '',
        brand_logo_url: profile.brand_logo_url || '',
      }));
    }
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from('brands')
        .select('id, required_email_domain')
        .eq('user_id', user.id)
        .maybeSingle();
      if (data) {
        setBrandRow(data as BrandRow);
        setForm((f) => ({ ...f, required_email_domain: data.required_email_domain || '' }));
      }
    })();
  }, [user]);

  const handleSave = async () => {
    if (!user) return;
    setIsLoading(true);

    const { error } = await supabase
      .from('profiles')
      .update({
        brand_name: form.brand_name,
        brand_description: form.brand_description,
        brand_logo_url: form.brand_logo_url
      })
      .eq('user_id', user.id);

    if (error) {
      toast({ title: 'Error updating profile', variant: 'destructive' });
      setIsLoading(false);
      return;
    }

    const cleanedDomain = form.required_email_domain
      .trim().toLowerCase().replace(/^@/, '');

    if (brandRow) {
      await supabase
        .from('brands')
        .update({
          brand_name: form.brand_name,
          brand_description: form.brand_description || null,
          brand_logo_url: form.brand_logo_url || null,
          required_email_domain: cleanedDomain || null,
        })
        .eq('id', brandRow.id);
    } else {
      const { data: created } = await supabase
        .from('brands')
        .insert({
          user_id: user.id,
          brand_name: form.brand_name,
          brand_description: form.brand_description || null,
          brand_logo_url: form.brand_logo_url || null,
          required_email_domain: cleanedDomain || null,
          is_active: true,
        })
        .select('id, required_email_domain')
        .maybeSingle();
      if (created) setBrandRow(created as BrandRow);
    }

    toast({ title: 'Profile updated!' });
    refreshProfile?.();
    setIsLoading(false);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-1">Brand Profile</h2>
        <p className="text-muted-foreground text-sm">Manage how your brand appears on Mijedu</p>
      </div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="bg-card/60 border border-border">
          <CardHeader className="pb-3">
            <CardTitle className="text-foreground flex items-center gap-2 text-base">
              <Building2 className="w-4 h-4 text-amber-500" />
              Brand Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-xl bg-muted flex items-center justify-center overflow-hidden border border-border">
                {form.brand_logo_url ? (
                  <img src={form.brand_logo_url} alt="Brand logo" className="w-full h-full object-cover" loading="lazy"
                    onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder.svg'; }} />
                ) : (
                  <Image className="w-8 h-8 text-slate-600" />
                )}
              </div>
              <div className="flex-1">
                <Label className="text-muted-foreground">Logo URL</Label>
                <Input placeholder="https://..." value={form.brand_logo_url}
                  onChange={(e) => setForm({ ...form, brand_logo_url: e.target.value })}
                  className="bg-muted border-border text-foreground mt-1" />
              </div>
            </div>

            <div>
              <Label className="text-muted-foreground">Brand Name</Label>
              <Input placeholder="Your brand name" value={form.brand_name}
                onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
                className="bg-muted border-border text-foreground mt-1" />
            </div>

            <div>
              <Label className="text-muted-foreground">Brand Description</Label>
              <Textarea placeholder="Tell students about your brand..." value={form.brand_description}
                onChange={(e) => setForm({ ...form, brand_description: e.target.value })}
                className="bg-muted border-border text-foreground mt-1 min-h-[100px]" />
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
              <Label className="text-foreground flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                Required signup email domain (optional)
              </Label>
              <Input
                placeholder="e.g. mijedu.com"
                value={form.required_email_domain}
                onChange={(e) => setForm({ ...form, required_email_domain: e.target.value })}
                className="bg-muted border-border text-foreground mt-2 font-mono"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                If set, new accounts registering under your brand must use{' '}
                <span className="font-mono text-amber-300">
                  @{form.required_email_domain.replace(/^@/, '') || 'yourbrand.com'}
                </span>.
              </p>
            </div>

            <Button onClick={handleSave} disabled={isLoading}
              className="w-full bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700">
              {isLoading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <><Save className="w-4 h-4 mr-2" /> Save Changes</>
              )}
            </Button>
          </CardContent>
        </Card>
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Card className="bg-gradient-to-br from-amber-500/10 to-orange-600/10 border border-amber-500/20">
          <CardContent className="p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-foreground" />
              </div>
              <div>
                <p className="text-foreground font-medium">Premium Partner</p>
                <p className="text-muted-foreground text-xs">Your brand has full access to Mijedu features</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 mt-4">
              <div className="text-center p-3 rounded-lg bg-card/60">
                <p className="text-2xl font-bold text-amber-500">∞</p>
                <p className="text-xs text-muted-foreground">Products</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-card/60">
                <p className="text-2xl font-bold text-amber-500">3</p>
                <p className="text-xs text-muted-foreground">Billboards</p>
              </div>
              <div className="text-center p-3 rounded-lg bg-card/60">
                <p className="text-2xl font-bold text-amber-500">∞</p>
                <p className="text-xs text-muted-foreground">Promos</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
};

export default BrandSettings;
