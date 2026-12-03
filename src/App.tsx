import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import ErrorBoundary from "@/components/ErrorBoundary";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from "react-router-dom";

const isNative = typeof window !== 'undefined' && 
  (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:');
const Router = isNative ? HashRouter : BrowserRouter;
import { AuthProvider } from "@/contexts/AuthContext";
import { useAuth } from '@/hooks/useAuth';
import { ViewAsProvider } from "@/contexts/ViewAsContext";
import { ProfileCardProvider } from "@/contexts/ProfileCardContext";
import ProfileCardOverlay from "@/components/ProfileCardOverlay";
import { useMaintenanceMode } from "@/hooks/useMaintenanceMode";
import { InteractionFeedbackProvider } from "@/components/InteractionFeedback";
import MaintenanceScreen from "@/components/MaintenanceScreen";
import ViewAsSimulator from "@/components/ViewAsSimulator";
import NetworkStatus from "@/components/NetworkStatus";
import PWAInstallPrompt from "@/components/PWAInstallPrompt";
import OnboardingNotification from "@/components/OnboardingNotification";
import OnboardingGate from "@/components/onboarding/OnboardingGate";
import TermsModal from "@/components/TermsModal";
import MobileAppShell from "@/components/MobileAppShell";
import { useBackButton } from "@/hooks/useBackButton";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { useRetentionReminder } from "@/hooks/useRetentionReminder";
import { lazy, Suspense, useEffect } from "react";
import { purgeExpired } from "@/lib/swrCache";

// Route pages are code-split: each page is fetched only when its route is
// first visited, so the initial bundle stays small. (All pages use default
// exports, which React.lazy requires.)
const Welcome = lazy(() => import("./pages/Welcome"));
const SectionDetailPage = lazy(() => import("@/components/marketing/SectionDetailPage"));
const Portal = lazy(() => import("./pages/Portal"));
const EntityPending = lazy(() => import("./pages/EntityPending"));
const Invite = lazy(() => import("./pages/Invite"));
const PageHub = lazy(() => import("./pages/PageHub"));
const SocietyFeed = lazy(() => import("./pages/SocietyFeed"));
const Gatekeeper = lazy(() => import("./pages/Gatekeeper"));
const Market = lazy(() => import("./pages/Market"));
const TribeFeed = lazy(() => import("./pages/TribeFeed"));
const Rooms = lazy(() => import("./pages/Rooms"));
const Reels = lazy(() => import("./pages/Reels"));
const RoomChat = lazy(() => import("./pages/RoomChat"));
const BusinessPortalLayout = lazy(() => import("./pages/business/BusinessPortalLayout"));
const BusinessOverview = lazy(() => import("./pages/business/BusinessOverview"));
const BusinessProfile = lazy(() => import("./pages/business/BusinessProfile"));
const BusinessPartnership = lazy(() => import("./pages/business/BusinessPartnership"));
const BusinessMarketplace = lazy(() => import("./pages/business/BusinessMarketplace"));
const BusinessCampaigns = lazy(() => import("./pages/business/BusinessCampaigns"));
const CampaignEditor = lazy(() => import("./pages/business/BusinessCampaigns").then(m => ({ default: m.CampaignEditor })));
const CampaignDetail = lazy(() => import("./pages/business/BusinessCampaigns").then(m => ({ default: m.CampaignDetail })));
const BusinessSponsorships = lazy(() => import("./pages/business/BusinessSponsorships"));
const BusinessEvents = lazy(() => import("./pages/business/BusinessEvents"));
const BusinessAnalytics = lazy(() => import("./pages/business/BusinessAnalytics"));
const BusinessBilling = lazy(() => import("./pages/business/BusinessBilling"));
const BusinessContracts = lazy(() => import("./pages/business/BusinessContracts"));
const BusinessProducts = lazy(() => import("./pages/business/BusinessProducts"));
const BusinessNotifications = lazy(() => import("./pages/business/BusinessNotifications"));
const Explore = lazy(() => import("./pages/Explore"));
const TribePage = lazy(() => import("./pages/TribePage"));
const BrandPage = lazy(() => import("./pages/BrandPage"));
const About = lazy(() => import("./pages/About"));
const Settings = lazy(() => import("./pages/Settings"));
const AdminSimulator = lazy(() => import("./pages/AdminSimulator"));
const BrandHub = lazy(() => import("./pages/BrandHub"));
const CreatorStudio = lazy(() => import("./pages/CreatorStudio"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const ExecutiveConsole = lazy(() => import("./pages/ExecutiveConsole"));
const TribeAdminHub = lazy(() => import("./pages/TribeAdminHub"));
const VerificationStation = lazy(() => import("./pages/VerificationStation"));
const Leaderboard = lazy(() => import("./pages/Leaderboard"));
const AzureFinancePage = lazy(() => import("./pages/market/AzureFinancePage"));
const VerdeNetworkPage = lazy(() => import("./pages/market/VerdeNetworkPage"));
const BeaconBankPage = lazy(() => import("./pages/market/BeaconBankPage"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const CheckEmail = lazy(() => import("./pages/CheckEmail"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const NotFound = lazy(() => import("./pages/NotFound"));
const AIAssistant = lazy(() => import("./pages/AIAssistant"));
const ShopOffice = lazy(() => import("./pages/ShopOffice"));
const TribePending = lazy(() => import("./pages/TribePending"));
const PostManagement = lazy(() => import("./pages/PostManagement"));
const SupportChat = lazy(() => import("./pages/SupportChat"));
const QueueDashboard = lazy(() => import("./pages/QueueDashboard"));
const ProductPage = lazy(() => import("./pages/ProductPage"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
    },
  },
});

// Root route: authenticated → /feed, otherwise → /auth
const RootRedirect = () => {
  const { user, profile, isSuperAdmin, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <Navigate to="/welcome" replace />;
  if (isSuperAdmin) return <Navigate to="/gatekeeper" replace />;
  if ((profile as any)?.status === 'queued') return <Navigate to="/queue" replace />;
  // Pending Brand/Media applicants get a locked review screen, not the app.
  // (Checked before tribe_id — applicants may not have a tribe.)
  if (profile?.entity_application) return <Navigate to="/entity-pending" replace />;
  // Accepted immediately on signup; only still need a tribe selected
  if (!profile?.tribe_id) return <Navigate to="/pending" replace />;
  return <Navigate to="/feed" replace />;
};

// Shown while a lazy route chunk is loading.
const PageFallback = () => (
  <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
  </div>
);

// Protected route for authenticated users (verified OR unverified — overlay handles the rest)
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, profile, isSuperAdmin, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/portal" replace />;
  }

  // Queued users are blocked from main app
  if (!isSuperAdmin && (profile as any)?.status === 'queued') {
    return <Navigate to="/queue" replace />;
  }

  // Pending Brand/Media applicants are locked to the review screen.
  if (!isSuperAdmin && profile?.entity_application) {
    return <Navigate to="/entity-pending" replace />;
  }

  // New users are accepted immediately; they just need a tribe
  if (!isSuperAdmin && !profile?.tribe_id) {
    return <Navigate to="/pending" replace />;
  }

  return <>{children}</>;
};

// Auth route - redirect if already authenticated
const AuthRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, profile, isSuperAdmin, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (user) {
    if (isSuperAdmin) return <Navigate to="/gatekeeper" replace />;
    if ((profile as any)?.status === 'queued') return <Navigate to="/queue" replace />;
    // Pending Brand/Media applicants are locked to the review screen.
    if (profile?.entity_application) return <Navigate to="/entity-pending" replace />;
    // Accepted immediately on signup; only still need a tribe selected
    if (!profile?.tribe_id) return <Navigate to="/pending" replace />;
    return <Navigate to="/feed" replace />;
  }

  return <>{children}</>;
};

// Admin route - only for tribe_admin and super_admin (platform authority)
const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, isAdmin, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return <Navigate to="/feed" replace />;
  }

  return <>{children}</>;
};

// Brand route - for brand owners (vip_brand role) — also allow super_admin access for management
const BrandRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, isVipBrand, isSuperAdmin, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user || (!isVipBrand && !isSuperAdmin)) {
    return <Navigate to="/feed" replace />;
  }

  return <>{children}</>;
};

// Media house route - for media_house role holders (page ownership marker)
// — also allow super_admin access for management
const MediaRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, isMediaHouse, isSuperAdmin, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon-purple border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user || (!isMediaHouse && !isSuperAdmin)) {
    return <Navigate to="/feed" replace />;
  }

  return <>{children}</>;
};

const AppRoutes = () => {
  const { isSuperAdmin } = useAuth();
  useBackButton();
  usePushNotifications();
  useRetentionReminder();
  const { isMaintenanceMode, maintenanceMessage, isLoading } = useMaintenanceMode();

  if (!isLoading && isMaintenanceMode && !isSuperAdmin) {
    return <MaintenanceScreen message={maintenanceMessage} />;
  }

  return (
    <>
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-full focus:bg-background focus:text-foreground focus:border focus:border-border focus:shadow-lg"
      >
        Skip to content
      </a>
      <Suspense fallback={<PageFallback />}>
      <main id="main" tabIndex={-1} className="outline-none">
      <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/welcome" element={<Welcome />} />
      {/* Marketing section detail pages — one shared template, data-driven */}
      <Route path="/campus-tribes" element={<SectionDetailPage slug="campus-tribes" />} />
      <Route path="/global-feed" element={<SectionDetailPage slug="global-feed" />} />
      <Route path="/bwalo-market" element={<SectionDetailPage slug="bwalo-market" />} />
      <Route path="/ai-tutor" element={<SectionDetailPage slug="ai-tutor" />} />
      <Route path="/explore-connect" element={<SectionDetailPage slug="explore-connect" />} />
      {/* Legacy duplicate sign-in retired — the MIJEDU Portal is the single
          auth entry point (shared sign-in + per-type signup tabs). */}
      <Route path="/auth" element={<Navigate to="/portal" replace />} />
      <Route
        path="/portal"
        element={
          <AuthRoute>
            <Portal />
          </AuthRoute>
        }
      />
      {/* Invite acceptance — public; reads everything from the token. */}
      <Route path="/invite/:token" element={<Invite />} />
      {/* Pending Brand/Media applicant — locked review screen. */}
      <Route path="/entity-pending" element={<ProtectedRoute><EntityPending /></ProtectedRoute>} />
      {/* Main pages wrapped in MobileAppShell for persistent bottom nav */}
      <Route element={<ProtectedRoute><MobileAppShell /></ProtectedRoute>}>
        <Route path="/feed" element={<SocietyFeed />} />
        <Route path="/explore" element={<Explore />} />
        <Route path="/tribe-feed" element={<TribeFeed />} />
        <Route path="/market" element={<Market />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="/pending" element={<ProtectedRoute><TribePending /></ProtectedRoute>} />
      <Route path="/queue" element={<QueueDashboard />} />
      <Route path="/gatekeeper" element={<AdminRoute><Gatekeeper /></AdminRoute>} />
      <Route path="/rooms" element={<ProtectedRoute><Rooms /></ProtectedRoute>} />
      <Route path="/reels" element={<ProtectedRoute><Reels /></ProtectedRoute>} />
      <Route path="/room/:roomId" element={<ProtectedRoute><RoomChat /></ProtectedRoute>} />
      <Route path="/business" element={<ProtectedRoute><BusinessPortalLayout /></ProtectedRoute>}>
        <Route index element={<BusinessOverview />} />
        <Route path="profile" element={<BusinessProfile />} />
        <Route path="partnership" element={<BusinessPartnership />} />
        <Route path="marketplace" element={<BusinessMarketplace />} />
        <Route path="campaigns" element={<BusinessCampaigns />} />
        <Route path="campaigns/new" element={<CampaignEditor />} />
        <Route path="campaigns/:id" element={<CampaignDetail />} />
        <Route path="campaigns/:id/edit" element={<CampaignEditor />} />
        <Route path="sponsorships" element={<BusinessSponsorships />} />
        <Route path="events" element={<BusinessEvents />} />
        <Route path="analytics" element={<BusinessAnalytics />} />
        <Route path="billing" element={<BusinessBilling />} />
        <Route path="contracts" element={<BusinessContracts />} />
        <Route path="products" element={<BusinessProducts />} />
        <Route path="notifications" element={<BusinessNotifications />} />
      </Route>
      <Route path="/tribe/:id" element={<ProtectedRoute><TribePage /></ProtectedRoute>} />
      <Route path="/brand/:id" element={<ProtectedRoute><BrandPage /></ProtectedRoute>} />
      <Route path="/about" element={<ProtectedRoute><About /></ProtectedRoute>} />
      <Route
        path="/admin/simulator"
        element={
          <AdminRoute>
            <AdminSimulator />
          </AdminRoute>
        }
      />
      <Route
        path="/brand-hub"
        element={
          <BrandRoute>
            <BrandHub />
          </BrandRoute>
        }
      />
      <Route
        path="/page-hub"
        element={
          <MediaRoute>
            <PageHub />
          </MediaRoute>
        }
      />
      <Route
        path="/shop-office"
        element={
          <ProtectedRoute>
            <ShopOffice />
          </ProtectedRoute>
        }
      />
      <Route
        path="/creator-studio"
        element={
          <AdminRoute>
            <CreatorStudio />
          </AdminRoute>
        }
      />
      <Route
        path="/executive-console"
        element={
          <AdminRoute>
            <ExecutiveConsole />
          </AdminRoute>
        }
      />
      <Route
        path="/tribe-admin/:tribeName?"
        element={
          <AdminRoute>
            <TribeAdminHub />
          </AdminRoute>
        }
      />
      <Route
        path="/verification-station"
        element={
          <AdminRoute>
            <VerificationStation />
          </AdminRoute>
        }
      />
      <Route
        path="/profile/:id"
        element={
          <ProtectedRoute>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/leaderboard"
        element={
          <ProtectedRoute>
            <Leaderboard />
          </ProtectedRoute>
        }
      />
      <Route path="/market/azure-finance" element={<ProtectedRoute><AzureFinancePage /></ProtectedRoute>} />
      <Route path="/market/verde-network" element={<ProtectedRoute><VerdeNetworkPage /></ProtectedRoute>} />
      <Route path="/market/beacon-bank" element={<ProtectedRoute><BeaconBankPage /></ProtectedRoute>} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/check-email" element={<CheckEmail />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="/ai-assistant" element={<ProtectedRoute><AIAssistant /></ProtectedRoute>} />
      <Route path="/post-management" element={<AdminRoute><PostManagement /></AdminRoute>} />
      <Route path="/support" element={<ProtectedRoute><SupportChat /></ProtectedRoute>} />
      <Route path="/support/:adminId" element={<ProtectedRoute><SupportChat /></ProtectedRoute>} />
      <Route path="/product/:id" element={<ProductPage />} />
      <Route path="*" element={<NotFound />} />
      </Routes>
      </main>
    </Suspense>
    </>
  );
};

const App = () => {
  useEffect(() => { purgeExpired(); }, []);
  return (
  <ErrorBoundary>
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="mijedu-theme">
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner
            richColors
            closeButton
            toastOptions={{
              style: {
                border: '1px solid hsl(var(--border))',
                borderRadius: 'var(--radius)',
                boxShadow: '0 8px 30px rgba(0, 0, 0, 0.08)',
              },
              classNames: {
                toast: 'font-sora',
              },
            }}
          />
          <Router>
            <AuthProvider>
              <ViewAsProvider>
                <ProfileCardProvider>
                  <InteractionFeedbackProvider>
                    <ViewAsSimulator />
                    <OnboardingGate />
                    <OnboardingNotification />
                    <TermsModal />
                    <ProfileCardOverlay />
                    <NetworkStatus />
                    <PWAInstallPrompt />
                    <AppRoutes />
                  </InteractionFeedbackProvider>
                </ProfileCardProvider>
              </ViewAsProvider>
            </AuthProvider>
          </Router>
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </ErrorBoundary>
  );
};

export default App;
