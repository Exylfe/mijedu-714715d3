import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Crown, ArrowLeft, Users, Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import GhostBottomNav from '@/components/GhostBottomNav';
import TeamPanel from '@/components/TeamPanel';

interface PageData {
  id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  is_active: boolean;
  status: string;
}

/**
 * Page Hub for media_house owners (§6.5). Minimal: page profile + team
 * management (entity_type='page'). Reuses TeamPanel.
 */
const PageHub = () => {
  const { user, isSuperAdmin } = useAuth();
  const navigate = useNavigate();
  const [page, setPage] = useState<PageData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const initPage = async () => {
    if (!user) return;
    setIsLoading(true);
    const { data } = await supabase
      .from('pages')
      .select('id, name, description, logo_url, is_active, status')
      .eq('user_id', user.id)
      .maybeSingle();
    setPage((data as PageData) || null);
    setIsLoading(false);
  };

  useEffect(() => {
    if (!user) { navigate('/portal'); return; }
    initPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-pink-500 animate-spin" />
      </div>
    );
  }

  if (!page) {
    return (
      <div className="min-h-screen bg-background pb-24">
        <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-xl border-b border-border/30">
          <div className="h-1 bg-gradient-to-r from-neon-purple to-neon-pink" />
          <div className="flex items-center gap-3 px-4 py-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="text-muted-foreground"><ArrowLeft className="w-5 h-5" /></Button>
            <h1 className="text-lg font-bold text-foreground">Page Office</h1>
          </div>
        </header>
        <div className="px-4 py-12 text-center space-y-4">
          <Crown className="w-16 h-16 text-pink-500 mx-auto" />
          <h2 className="text-xl font-bold text-foreground">Setting up your page...</h2>
          <p className="text-sm text-muted-foreground max-w-xs mx-auto">We couldn't find your page record. Tap retry or contact an admin.</p>
          <Button onClick={initPage} className="bg-gradient-to-r from-neon-purple to-neon-pink text-white">
            <RefreshCw className="w-4 h-4 mr-2" /> Retry
          </Button>
        </div>
        <GhostBottomNav activeItem="home" onItemClick={(item) => {
          switch (item) { case 'home': navigate('/feed'); break; case 'discover': navigate('/explore'); break; case 'chat': navigate('/tribe-feed'); break; case 'market': navigate('/market'); break; }
        }} isVisible={true} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-xl border-b border-border/30">
        <div className="h-1 bg-gradient-to-r from-neon-purple to-neon-pink" />
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="text-muted-foreground"><ArrowLeft className="w-5 h-5" /></Button>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-neon-purple/20 to-neon-pink/20 flex items-center justify-center overflow-hidden">
              {page.logo_url ? <img src={page.logo_url} alt={page.name} className="w-full h-full object-cover" /> : <Crown className="w-5 h-5 text-pink-600" />}
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Page Office</h1>
              <p className="text-xs text-muted-foreground">{page.name}</p>
            </div>
          </div>
          <Badge className={page.is_active ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/30' : 'bg-destructive/15 text-destructive border-destructive/30'}>
            {page.is_active ? 'Active' : 'Suspended'}
          </Badge>
        </div>
      </header>

      <div className="px-4 py-6">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 rounded-2xl border border-border/50 bg-card mb-6"
        >
          <h2 className="text-lg font-bold text-foreground">{page.name}</h2>
          <p className="text-sm text-muted-foreground mt-1">{page.description || 'Your media hub page — content tools coming soon.'}</p>
        </motion.div>

        <h2 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
          <Users className="w-5 h-5 text-pink-500" />
          Team
        </h2>
        <TeamPanel
          entityType="page"
          entityId={page.id}
          currentUserId={user?.id ?? ''}
          isSuperAdmin={isSuperAdmin}
        />
      </div>

      <GhostBottomNav activeItem="home" onItemClick={(item) => {
        switch (item) { case 'home': navigate('/feed'); break; case 'discover': navigate('/explore'); break; case 'chat': navigate('/tribe-feed'); break; case 'market': navigate('/market'); break; }
      }} isVisible={true} />
    </div>
  );
};

export default PageHub;
