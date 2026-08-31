import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Home, Compass, MessageCircle, Store, User } from 'lucide-react';
import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { usePresence } from '@/hooks/usePresence';

import AdaptiveLogo from '@/components/AdaptiveLogo';
import NotificationBell from '@/components/NotificationBell';

type NavItem = 'home' | 'discover' | 'chat' | 'market' | 'profile';

const navItems: { id: NavItem; icon: typeof Home; label: string; path: string }[] = [
  { id: 'home', icon: Home, label: 'Feed', path: '/feed' },
  { id: 'discover', icon: Compass, label: 'Explore', path: '/explore' },
  { id: 'chat', icon: MessageCircle, label: 'Tribe', path: '/tribe-feed' },
  { id: 'market', icon: Store, label: 'Bwalo', path: '/market' },
  { id: 'profile', icon: User, label: 'Profile', path: '/settings' },
];

const routeToNav: Record<string, NavItem> = {
  '/feed': 'home',
  '/explore': 'discover',
  '/tribe-feed': 'chat',
  '/market': 'market',
  '/settings': 'profile',
};

const MobileAppShell = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const activeItem = routeToNav[location.pathname] || 'home';
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Presence heartbeat — powers the real online dot across the app.
  usePresence(user?.id);


  // Prefetch data for other tabs on mount
  useEffect(() => {
    queryClient.prefetchQuery({
      queryKey: ['tribes-prefetch'],
      queryFn: async () => {
        const { data } = await supabase
          .from('tribes')
          .select('id, name, type')
          .eq('is_visible', true)
          .order('name')
          .limit(20);
        return data ?? [];
      },
      staleTime: 2 * 60 * 1000,
    });
  }, [queryClient]);

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop ambient glow — keeps the centered column from feeling empty on wide screens */}
      <div aria-hidden className="hidden lg:block pointer-events-none fixed inset-x-0 top-0 z-0 h-[30rem] overflow-hidden">
        <div
          className="absolute -top-32 left-1/2 -translate-x-1/2 w-[56rem] h-full rounded-full"
          style={{ background: 'radial-gradient(closest-side, hsl(var(--primary) / 0.10), transparent 72%)' }}
        />
        <div
          className="absolute -top-24 right-[8%] w-[24rem] h-[20rem] rounded-full"
          style={{ background: 'radial-gradient(closest-side, hsl(var(--secondary) / 0.08), transparent 72%)' }}
        />
      </div>

      {/* Desktop top nav — fluid glass island */}
      <header
        className="hidden lg:block sticky top-0 z-40 bg-background/85 backdrop-blur-xl border-b border-border/60"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="max-w-2xl mx-auto w-full flex items-center gap-1 px-4 py-2">
          <button
            onClick={() => navigate('/feed')}
            aria-label="Mijedu home"
            className="flex items-center gap-2 mr-2 shrink-0 rounded-xl hover:opacity-90 transition-opacity"
          >
            <AdaptiveLogo size="w-8 h-8" />
            <span className="font-bold text-lg gradient-text hidden sm:block">Mijedu</span>
          </button>
          {navItems.map((item) => {
            const isActive = activeItem === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.path)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                }`}
              >
                <Icon className="w-4 h-4" strokeWidth={isActive ? 2.5 : 1.8} />
                {item.label}
              </button>
            );
          })}
          <div className="ml-auto flex items-center">
            {user && <NotificationBell />}
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto w-full">
        <Outlet />
      </div>

      {/* Persistent Bottom Nav — floating glass pill (mobile only) */}
      <nav
        className="fixed left-1/2 -translate-x-1/2 z-40 w-[min(92vw,420px)] lg:hidden"
        style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="absolute inset-0 rounded-full border border-border/60 bg-background/85 backdrop-blur-xl shadow-lg shadow-primary/5" />
        <div className="relative flex items-center justify-around px-1.5 py-2">
          {navItems.map((item) => {
            const isActive = activeItem === item.id;
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                onClick={() => navigate(item.path)}
                className="relative flex flex-col items-center gap-0.5 px-3 py-1 min-h-[44px] min-w-[44px]"
              >
                {isActive && (
                  <motion.div
                    layoutId="shellNavGlow"
                    className="absolute inset-0 rounded-full"
                    style={{
                      background: 'linear-gradient(135deg, hsl(var(--primary) / 0.14), hsl(var(--secondary) / 0.14))',
                    }}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  />
                )}

                <div className={`relative z-10 ${isActive ? 'text-primary' : 'text-muted-foreground'}`}>
                  <Icon
                    className="w-5 h-5"
                    strokeWidth={isActive ? 2.5 : 1.8}
                  />
                </div>

                <span className={`relative z-10 text-[10px] font-medium ${
                  isActive ? 'text-primary' : 'text-muted-foreground'
                }`}>
                  {item.label}
                </span>

                {item.id === 'market' && (
                  <div className="absolute top-0.5 right-1.5 w-1.5 h-1.5 rounded-full bg-secondary animate-pulse" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default MobileAppShell;
