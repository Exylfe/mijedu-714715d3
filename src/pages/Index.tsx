import { useState, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import SplashScreen from '@/components/SplashScreen';
import TribeCard, { Tribe } from '@/components/TribeCard';
import BottomNav from '@/components/BottomNav';
import VerificationGate from '@/components/VerificationGate';
import { useAuth } from '@/contexts/AuthContext';
import AdaptiveLogo from '@/components/AdaptiveLogo';
import { LogIn, Shield, Sparkles, ShieldCheck, GraduationCap, Mic } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EASE } from '@/lib/motion';

const colleges: Tribe[] = [
  { id: 'university-a', name: 'University Tribe A', type: 'college', members: 2340, description: 'Premier academic institution community' },
  { id: 'university-b', name: 'University Tribe B', type: 'college', members: 4520, description: 'Leading research university network' },
  { id: 'university-c', name: 'University Tribe C', type: 'college', members: 1890, description: 'Innovation and technology campus' },
  { id: 'university-d', name: 'University Tribe D', type: 'college', members: 1650, description: 'Agricultural sciences community' },
  { id: 'university-e', name: 'University Tribe E', type: 'college', members: 2100, description: 'Northern campus collective' },
];

const mediaHubs: Tribe[] = [
  { id: 'media-alpha', name: 'Media Hub Alpha', type: 'media', members: 890, description: 'Premium content creators collective' },
  { id: 'media-beta', name: 'Media Hub Beta', type: 'media', members: 560, description: 'Exclusive influencer network' },
  { id: 'media-gamma', name: 'Media Hub Gamma', type: 'media', members: 720, description: 'Elite media professionals hub' },
];


const formatCompact = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k+` : `${n}`;

const Index = () => {
  const [showSplash, setShowSplash] = useState(true);
  const [activeNav, setActiveNav] = useState<'home' | 'discover' | 'chat' | 'market'>('home');
  const [selectedTribe, setSelectedTribe] = useState<Tribe | null>(null);
  const { user, profile, isLoading, isAdmin, isSuperAdmin } = useAuth();
  const navigate = useNavigate();

  const tribeCount = colleges.length + mediaHubs.length;
  const totalMembers = [...colleges, ...mediaHubs].reduce((sum, t) => sum + (t.members ?? 0), 0);

  // Redirect verified users or super admins to feed
  useEffect(() => {
    if (!isLoading && (isSuperAdmin || profile?.is_verified)) {
      navigate('/feed', { replace: true });
    }
  }, [profile, isLoading, isSuperAdmin, navigate]);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  // Show loading while checking auth - prevents flash of tribe page
  if (isLoading || isSuperAdmin || profile?.is_verified) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const handleTribeClick = (tribe: Tribe) => {
    setSelectedTribe(tribe);
  };

  const handleCloseGate = () => {
    setSelectedTribe(null);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Splash Screen */}
      {showSplash && <SplashScreen onComplete={handleSplashComplete} />}

      {/* Ambient glow orbs */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 -left-24 w-[28rem] h-[28rem] bg-primary/20 glow-orb animate-pulse-glow" />
        <div className="absolute top-1/3 -right-32 w-[26rem] h-[26rem] bg-secondary/15 glow-orb animate-pulse-glow" style={{ animationDelay: '1.2s' }} />
        <div className="absolute bottom-0 left-1/3 w-96 h-96 bg-primary/10 glow-orb" />
      </div>

      {/* Main content */}
      <motion.main
        initial={{ opacity: 0 }}
        animate={{ opacity: showSplash ? 0 : 1 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 pb-24"
      >
        {/* Header */}
        <header className="sticky top-0 z-30 glass border-b border-border/50">
          <div className="flex items-center justify-between px-4 py-3">
            <div className="flex items-center gap-3">
              <AdaptiveLogo size="w-10 h-10" />
              <div>
                <h1 className="text-lg font-bold gradient-text">Mijedu</h1>
                <p className="text-xs text-muted-foreground">Tribe Directory</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isAdmin && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/gatekeeper')}
                  aria-label="Admin gatekeeper"
                  className="text-neon-purple"
                >
                  <Shield className="w-4 h-4" />
                </Button>
              )}
              {!user ? (
                <Button
                  size="sm"
                  onClick={() => navigate('/auth')}
                  className="text-neon-purple"
                >
                  <LogIn className="w-4 h-4 mr-2" />
                  Sign In
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  <span className="text-xs text-muted-foreground">Online</span>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content */}
        <div className="px-4 py-6">
          {/* Hero */}
          <section className="relative mb-10">
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE }}
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-primary/20 bg-primary/5 text-xs font-medium text-primary">
                <Sparkles className="w-3.5 h-3.5" />
                Private campus communities
              </div>
            </motion.div>

            <motion.h2
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08, ease: EASE }}
              className="mt-5 text-4xl md:text-5xl font-bold tracking-tight text-foreground"
            >
              Find your{' '}
              <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                tribe.
              </span>
            </motion.h2>

            <motion.p
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16, ease: EASE }}
              className="mt-3 text-muted-foreground text-sm md:text-base max-w-md"
            >
              Join exclusive campus communities. Connect with your people, share what matters, and belong somewhere that feels like home.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.24, ease: EASE }}
              className="mt-6 flex flex-wrap gap-3"
            >
              <div className="px-4 py-2.5 rounded-2xl border border-border/60 bg-background/60 backdrop-blur-sm">
                <span className="text-lg font-bold text-foreground">{tribeCount}</span>
                <span className="text-xs text-muted-foreground ml-1.5">Tribe{tribeCount === 1 ? '' : 's'}</span>
              </div>
              <div className="px-4 py-2.5 rounded-2xl border border-border/60 bg-background/60 backdrop-blur-sm">
                <span className="text-lg font-bold text-foreground">{formatCompact(totalMembers)}</span>
                <span className="text-xs text-muted-foreground ml-1.5">Students</span>
              </div>
              <div className="px-4 py-2.5 rounded-2xl border border-border/60 bg-background/60 backdrop-blur-sm flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-primary" />
                <span className="text-xs font-medium text-foreground">Verified access</span>
              </div>
            </motion.div>
          </section>

          {/* Colleges section */}
          <motion.section
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.5, ease: EASE }}
            className="mb-10"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-1.5 h-7 rounded-full bg-gradient-to-b from-primary to-primary/30" />
              <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-primary" />
                Colleges
              </h3>
              <span className="ml-auto text-xs font-medium text-primary px-2.5 py-1 bg-primary/10 rounded-full">
                {colleges.length} tribe{colleges.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {colleges.map((tribe, index) => (
                <TribeCard
                  key={tribe.id}
                  tribe={tribe}
                  index={index}
                  onClick={handleTribeClick}
                />
              ))}
            </div>
          </motion.section>

          {/* Media Hubs section */}
          <motion.section
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.5, ease: EASE }}
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-1.5 h-7 rounded-full bg-gradient-to-b from-secondary to-secondary/30" />
              <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
                <Mic className="w-5 h-5 text-secondary" />
                Media & Influencer Hubs
              </h3>
              <span className="ml-auto text-xs font-medium text-secondary px-2.5 py-1 bg-secondary/10 rounded-full">
                {mediaHubs.length} hub{mediaHubs.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {mediaHubs.map((tribe, index) => (
                <TribeCard
                  key={tribe.id}
                  tribe={tribe}
                  index={index + colleges.length}
                  onClick={handleTribeClick}
                />
              ))}
            </div>
          </motion.section>
        </div>
      </motion.main>

      {/* Bottom Navigation */}
      {!showSplash && (
        <BottomNav activeItem={activeNav} onItemClick={setActiveNav} />
      )}

      {/* Verification Gate Modal */}
      {selectedTribe && (
        <VerificationGate tribe={selectedTribe} onClose={handleCloseGate} />
      )}
    </div>
  );
};

export default Index;
