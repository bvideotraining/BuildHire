import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Briefcase,
  Download,
  FileText,
  Languages,
  LayoutDashboard,
  LogOut,
  Moon,
  Newspaper,
  Settings,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import {
  Lang,
  MERMAID_ER_DIAGRAM,
  PERMISSION_MATRIX,
  SITEMAP_ROUTES,
  UI_COPY,
  USER_FLOWS,
} from './data/productPlan';
import type { AdminTab } from './components/phase9/AdminDashboard';
import type { DropdownListKey } from './lib/dropdownCatalog';
import type { SettingsTab } from './components/settings/SettingsCenter';
import type { CareerHubTab } from './components/career/CareerHubWorkspace';
import { PublicHomePage } from './components/home/PublicHomePage';
import { ProfileCompletionBar } from './components/dashboard/ProfileCompletionBar';
import { CmsIconRenderer } from './components/cms/CmsIconRenderer';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SiteConfigProvider, useSiteConfig } from './context/SiteConfigContext';
import {
  ADMIN_OR_EMPLOYER_MENU_TARGETS,
  SEEKER_OR_ADMIN_MENU_TARGETS,
  canAccessMenuItem,
  mergeMenuItemsWithShowInMenuPages,
  resolveMenuNavigationAction,
  sanitizeSafeUrl,
  type CmsPageKind,
  type ResolvedMenuNavigationAction,
  type SiteMenuItem,
} from './lib/cmsWebsite';
import { resolveCmsMediaUrl } from './lib/cmsMediaPresets';
import {
  extractJobIdFromCampaign,
  extractUrlJobParam,
  OPEN_SHARED_JOB_EVENT,
} from './lib/socialShare';
import {
  extractUrlProfileParam,
  OPEN_PUBLIC_PROFILE_EVENT,
} from './lib/publicProfile';
import { Button } from './components/ui/button';
import { EmptyState, Skeleton, ToastItem, ToastStack } from './components/ui/feedback-data';
import { ErrorBoundary } from './components/ui/error-boundary';
import {
  subscribeCandidateInvitations,
  subscribeMyMessageThreads,
} from './lib/phase7Firestore';

const SitemapSection = lazy(() =>
  import('./components/phase1/SitemapSection').then((m) => ({ default: m.SitemapSection }))
);
const UserFlowsSection = lazy(() =>
  import('./components/phase1/UserFlowsSection').then((m) => ({ default: m.UserFlowsSection }))
);
const PermissionMatrixSection = lazy(() =>
  import('./components/phase1/PermissionMatrixSection').then((m) => ({
    default: m.PermissionMatrixSection,
  }))
);
const ErModelSection = lazy(() =>
  import('./components/phase1/ErModelSection').then((m) => ({ default: m.ErModelSection }))
);
const TokensShowcase = lazy(() =>
  import('./components/phase2/TokensShowcase').then((m) => ({ default: m.TokensShowcase }))
);
const ComponentsShowcase = lazy(() =>
  import('./components/phase2/ComponentsShowcase').then((m) => ({
    default: m.ComponentsShowcase,
  }))
);
const LayoutGridsAndMockups = lazy(() =>
  import('./components/phase2/LayoutGridsAndMockups').then((m) => ({
    default: m.LayoutGridsAndMockups,
  }))
);
const DatabaseExplorer = lazy(() =>
  import('./components/phase3/DatabaseExplorer').then((m) => ({ default: m.DatabaseExplorer }))
);
const AuthForms = lazy(() =>
  import('./components/phase4/AuthForms').then((m) => ({ default: m.AuthForms }))
);
const OnboardingWizards = lazy(() =>
  import('./components/phase4/OnboardingWizards').then((m) => ({ default: m.OnboardingWizards }))
);
const Phase5JobsWorkspace = lazy(() =>
  import('./components/phase5/Phase5JobsWorkspace').then((m) => ({
    default: m.Phase5JobsWorkspace,
  }))
);
const Phase6ResumesWorkspace = lazy(() =>
  import('./components/phase6/Phase6ResumesWorkspace').then((m) => ({
    default: m.Phase6ResumesWorkspace,
  }))
);
const Phase7TalentWorkspace = lazy(() =>
  import('./components/phase7/Phase7TalentWorkspace').then((m) => ({
    default: m.Phase7TalentWorkspace,
  }))
);
const AssessmentCenter = lazy(() =>
  import('./components/phase8/AssessmentCenter').then((m) => ({ default: m.AssessmentCenter }))
);
const AdminDashboard = lazy(() =>
  import('./components/phase9/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const CareerHubWorkspace = lazy(() =>
  import('./components/career/CareerHubWorkspace').then((m) => ({
    default: m.CareerHubWorkspace,
  }))
);
const ResumeBankWorkspace = lazy(() =>
  import('./components/resume-bank/ResumeBankWorkspace').then((m) => ({
    default: m.ResumeBankWorkspace,
  }))
);
const BlogPublicSection = lazy(() =>
  import('./components/cms/CmsPublicRenderer').then((m) => ({ default: m.BlogPublicSection }))
);
const CmsPagePublicView = lazy(() =>
  import('./components/cms/CmsPublicRenderer').then((m) => ({ default: m.CmsPagePublicView }))
);
const PublicSeekerProfilePage = lazy(() =>
  import('./components/profile/PublicSeekerProfilePage').then((m) => ({
    default: m.PublicSeekerProfilePage,
  }))
);
const SharedJobPage = lazy(() =>
  import('./components/phase5/SharedJobPage').then((m) => ({
    default: m.SharedJobPage,
  }))
);

type ActivePhase =
  | 'home'
  | 'public-profile'
  | 'shared-job'
  | 'settings'
  | 'blog'
  | 'cms-page'
  | 'career-hub'
  | 'resume-bank'
  | 'phase9'
  | 'phase8'
  | 'phase7'
  | 'phase6'
  | 'phase5'
  | 'phase4'
  | 'phase3'
  | 'phase2'
  | 'phase1';

function BuildHireShell() {
  const { user, effectiveRole, isAdmin, busy, syncLocale, logout } = useAuth();
  const { branding, menus, blogSettings, pages, applyThemeToDocument } = useSiteConfig();
  const [lang, setLang] = useState<Lang>('en');
  const [darkMode, setDarkMode] = useState(false);
  const [activeProfileParam, setActiveProfileParam] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return extractUrlProfileParam(
      window.location.search,
      window.location.hash,
      window.location.pathname
    );
  });
  const [activeSharedJobParam, setActiveSharedJobParam] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return extractUrlJobParam(
      window.location.search,
      window.location.hash,
      window.location.pathname
    );
  });
  const [activeSharedCampaignJobId, setActiveSharedCampaignJobId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return extractJobIdFromCampaign(window.location.search);
  });
  const [activePhase, setActivePhase] = useState<ActivePhase>(() => {
    if (typeof window !== 'undefined') {
      if (
        extractUrlProfileParam(
          window.location.search,
          window.location.hash,
          window.location.pathname
        )
      ) {
        return 'public-profile';
      }
      if (
        extractUrlJobParam(
          window.location.search,
          window.location.hash,
          window.location.pathname
        ) ||
        extractJobIdFromCampaign(window.location.search)
      ) {
        return 'shared-job';
      }
    }
    return 'home';
  });
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('users');
  const [adminTabSyncNonce, setAdminTabSyncNonce] = useState(0);
  const [adminInitialDropdownKey, setAdminInitialDropdownKey] = useState<DropdownListKey | undefined>(
    undefined
  );
  const [adminSettingsTab, setAdminSettingsTab] = useState<SettingsTab | undefined>(undefined);
  const [selectedCmsSlug, setSelectedCmsSlug] = useState<string | null>(null);
  const [selectedHomeJobId, setSelectedHomeJobId] = useState<string | null>(null);
  const [homeDiscoveryTab, setHomeDiscoveryTab] = useState<'specialty' | 'level' | 'city'>('specialty');
  const [homeDiscoverySyncNonce, setHomeDiscoverySyncNonce] = useState(0);
  const [careerInitialTab, setCareerInitialTab] = useState<CareerHubTab>('applications');
  const [careerTabSyncNonce, setCareerTabSyncNonce] = useState(0);
  const [resumeStudioTab, setResumeStudioTab] = useState<'upload' | 'manual' | undefined>(undefined);
  const [resumeStudioSyncNonce, setResumeStudioSyncNonce] = useState(0);
  const [unreadThreadCount, setUnreadThreadCount] = useState(0);
  const [pendingInviteCount, setPendingInviteCount] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const activePhaseRef = useRef<ActivePhase>(activePhase);
  activePhaseRef.current = activePhase;

  const canSeeAdminOrEmployerMenu = Boolean(
    user && (isAdmin || effectiveRole === 'ADMIN' || effectiveRole === 'EMPLOYER')
  );
  const canSeeSeekerCareerHub = Boolean(
    user && (isAdmin || effectiveRole === 'JOB_SEEKER' || effectiveRole === 'ADMIN')
  );

  const clearRouteHash = useCallback(() => {
    if (typeof window === 'undefined' || !window.location.hash) return;
    try {
      const url = new URL(window.location.href);
      url.hash = '';
      window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    } catch {
      // Safe fallback
    }
  }, []);

  useEffect(() => {
    if (!canSeeAdminOrEmployerMenu && ADMIN_OR_EMPLOYER_MENU_TARGETS.has(activePhase)) {
      setActivePhase('home');
    }
    if (!canSeeSeekerCareerHub && SEEKER_OR_ADMIN_MENU_TARGETS.has(activePhase)) {
      setActivePhase('home');
    }
    if (!isAdmin && (activePhase === 'phase1' || activePhase === 'phase2' || activePhase === 'phase3')) {
      setActivePhase('home');
    }
  }, [canSeeAdminOrEmployerMenu, canSeeSeekerCareerHub, isAdmin, activePhase]);

  useEffect(() => {
    if (activePhase === 'settings') {
      setAdminInitialTab('settings');
      setActivePhase(canSeeAdminOrEmployerMenu ? 'phase9' : 'home');
    }
  }, [activePhase, canSeeAdminOrEmployerMenu]);

  useEffect(() => {
    if (!user?.uid || !user.emailVerified || !effectiveRole) {
      setUnreadThreadCount(0);
      setPendingInviteCount(0);
      return;
    }
    const unsubThreads = subscribeMyMessageThreads(user.uid, effectiveRole, (threads) => {
      let unread = 0;
      for (const thread of threads) {
        if (thread.employerUid === user.uid && (thread.employerUnreadCount ?? 0) > 0) {
          unread += 1;
        } else if (thread.candidateUid === user.uid && (thread.candidateUnreadCount ?? 0) > 0) {
          unread += 1;
        }
      }
      setUnreadThreadCount(unread);
    });

    let unsubInvites: (() => void) | null = null;
    if (effectiveRole === 'JOB_SEEKER' || isAdmin) {
      unsubInvites = subscribeCandidateInvitations(user.uid, (invites) => {
        setPendingInviteCount(invites.filter((inv) => inv.status === 'PENDING').length);
      });
    } else {
      setPendingInviteCount(0);
    }

    return () => {
      unsubThreads();
      unsubInvites?.();
    };
  }, [user?.uid, user?.emailVerified, effectiveRole, isAdmin]);

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    void syncLocale(lang);
  }, [lang, syncLocale]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    applyThemeToDocument(darkMode, lang);
  }, [darkMode, lang, branding, applyThemeToDocument]);

  // Open shared CMS pages, blog posts, Career Hub, Admin sections, or #settings-* deep links
  useEffect(() => {
    const scrollAfterMount = (id: string) => {
      window.setTimeout(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    };

    const applyHashRoute = () => {
      const h = window.location.hash;
      if (!h) return;

      const careerTabMap: Record<string, CareerHubTab> = {
        '#career-hub': 'applications',
        '#career-applications': 'applications',
        '#career-inbox': 'inbox',
        '#career-saved': 'saved',
        '#career-alerts': 'alerts',
      };
      if (h in careerTabMap && canSeeSeekerCareerHub) {
        setCareerInitialTab(careerTabMap[h]);
        setCareerTabSyncNonce((n) => n + 1);
        setActivePhase('career-hub');
        scrollAfterMount(h.slice(1));
        return;
      }
      const settingsMap: Record<string, SettingsTab> = {
        '#settings-firebase': 'firebase',
        '#settings-google': 'google',
        '#settings-social': 'social',
        '#settings-rbac': 'rbac',
        '#settings-ai': 'ai',
        '#settings-integrations': 'integrations',
        '#settings-email': 'email',
        '#settings-secrets': 'secrets',
      };
      if (h in settingsMap && canSeeAdminOrEmployerMenu) {
        setAdminSettingsTab(settingsMap[h]);
        setAdminInitialTab('settings');
        setAdminTabSyncNonce((n) => n + 1);
        setActivePhase('phase9');
        scrollAfterMount(h.slice(1));
        return;
      }
      const adminTabMap: Record<string, AdminTab> = {
        '#admin-users': 'users',
        '#admin-seekers': 'seekers',
        '#admin-employers': 'employers',
        '#admin-jobs': 'jobs',
        '#admin-cms': 'cms',
        '#admin-logs': 'logs',
        '#admin-dropdowns': 'dropdowns',
        '#admin-email': 'email',
        '#admin-settings': 'settings',
        '#admin-dangerous': 'dangerous',
      };
      if (h in adminTabMap && canSeeAdminOrEmployerMenu) {
        setAdminInitialTab(adminTabMap[h]);
        setAdminTabSyncNonce((n) => n + 1);
        setActivePhase('phase9');
        scrollAfterMount(h.slice(1));
        return;
      }
      if (h === '#home-career-levels' || h === '#home-categories') {
        setHomeDiscoveryTab(h === '#home-career-levels' ? 'level' : 'specialty');
        setHomeDiscoverySyncNonce((n) => n + 1);
        setActivePhase('home');
        scrollAfterMount('home-discovery');
        return;
      }
      if (h.startsWith('#profile-')) {
        const profSlug = decodeURIComponent(h.slice('#profile-'.length)).trim();
        if (profSlug) {
          setActiveProfileParam(profSlug);
          setActivePhase('public-profile');
          return;
        }
      }
      if (h.startsWith('#job-')) {
        const jobSlug = decodeURIComponent(h.slice('#job-'.length)).trim();
        if (jobSlug) {
          setActiveSharedJobParam(jobSlug);
          setActiveSharedCampaignJobId(extractJobIdFromCampaign(window.location.search));
          setActivePhase('shared-job');
          return;
        }
      }
      if (h.startsWith('#cms-')) {
        const slug = h.slice(5);
        const match = pages.find((p) => p.slug === slug && p.status === 'PUBLISHED');
        if (match) {
          if (match.kind === 'POST') {
            setActivePhase('blog');
          } else if (match.slug === 'home') {
            setActivePhase('home');
          } else {
            setSelectedCmsSlug(match.slug);
            setActivePhase('cms-page');
          }
        }
      }
    };
    applyHashRoute();
    const handlePopState = () => {
      const currentPhase = activePhaseRef.current;
      const nextParam = extractUrlProfileParam(
        window.location.search,
        window.location.hash,
        window.location.pathname
      );
      if (nextParam) {
        setActiveProfileParam(nextParam);
        setActivePhase('public-profile');
        return;
      } else if (currentPhase === 'public-profile') {
        setActiveProfileParam(null);
        setActivePhase('home');
      }

      const nextJobParam = extractUrlJobParam(
        window.location.search,
        window.location.hash,
        window.location.pathname
      );
      const nextCampaignId = extractJobIdFromCampaign(window.location.search);
      if (nextJobParam || nextCampaignId) {
        setActiveSharedJobParam(nextJobParam || nextCampaignId);
        setActiveSharedCampaignJobId(nextCampaignId);
        setActivePhase('shared-job');
      } else if (currentPhase === 'shared-job') {
        setActiveSharedJobParam(null);
        setActiveSharedCampaignJobId(null);
        setActivePhase('home');
      }
    };
    const handleOpenProfileEvent = (event: Event) => {
      const custom = event as CustomEvent<{ slugOrUid?: string }>;
      const targetSlug = custom.detail?.slugOrUid?.trim();
      if (!targetSlug) return;
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('job');
        url.searchParams.set('profile', targetSlug);
        url.hash = '';
        window.history.pushState({}, '', `${url.pathname}?${url.searchParams.toString()}`);
      } catch {
        // Safe fallback if pushState blocked
      }
      setActiveProfileParam(targetSlug);
      setActivePhase('public-profile');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const handleOpenSharedJobEvent = (event: Event) => {
      const custom = event as CustomEvent<{ jobParam?: string; jobId?: string }>;
      const targetJobParam = custom.detail?.jobParam?.trim();
      const targetJobId = custom.detail?.jobId?.trim() || null;
      if (!targetJobParam && !targetJobId) return;
      const resolvedParam = targetJobParam || targetJobId!;
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('profile');
        url.searchParams.set('job', resolvedParam);
        if (targetJobId) {
          url.searchParams.set('utm_campaign', `job_${targetJobId}`.slice(0, 80));
        }
        if (url.pathname.match(/^\/(jobs?|profile)\//i)) {
          url.pathname = '/';
        }
        url.hash = '';
        window.history.pushState({}, '', `${url.pathname}?${url.searchParams.toString()}`);
      } catch {
        // Safe fallback if pushState blocked
      }
      setActiveSharedJobParam(resolvedParam);
      setActiveSharedCampaignJobId(targetJobId);
      setActivePhase('shared-job');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('hashchange', applyHashRoute);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener(OPEN_PUBLIC_PROFILE_EVENT, handleOpenProfileEvent);
    window.addEventListener(OPEN_SHARED_JOB_EVENT, handleOpenSharedJobEvent);
    return () => {
      window.removeEventListener('hashchange', applyHashRoute);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener(OPEN_PUBLIC_PROFILE_EVENT, handleOpenProfileEvent);
      window.removeEventListener(OPEN_SHARED_JOB_EVENT, handleOpenSharedJobEvent);
    };
  }, [pages, canSeeAdminOrEmployerMenu, canSeeSeekerCareerHub]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSignOut = async () => {
    try {
      await logout();
      pushToast({
        tone: 'info',
        title: lang === 'en' ? 'Signed out' : 'تم تسجيل الخروج',
        message: lang === 'en' ? 'Your session has been closed.' : 'تم إنهاء جلستك بنجاح.',
      });
    } catch {
      pushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Sign out failed' : 'تعذر تسجيل الخروج',
        message: lang === 'en' ? 'Please try again.' : 'يرجى المحاولة مرة أخرى.',
      });
    }
  };

  const executeNavigationAction = useCallback(
    (action: ResolvedMenuNavigationAction) => {
      if (action.type === 'NONE') return;
      if (action.type === 'EXTERNAL_URL') {
        const anchor = document.createElement('a');
        anchor.href = action.url;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.click();
        return;
      }
      clearRouteHash();
      if (action.type === 'BLOG') {
        setActivePhase('blog');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (action.type === 'CMS_PAGE') {
        setSelectedCmsSlug(action.slug);
        setActivePhase('cms-page');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (action.phase === 'settings') {
        setAdminInitialTab('settings');
        setAdminTabSyncNonce((n) => n + 1);
        setActivePhase('phase9');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (action.phase === 'phase9') {
        setAdminInitialTab('users');
        setAdminTabSyncNonce((n) => n + 1);
      } else if (action.phase === 'career-hub') {
        setCareerInitialTab('applications');
        setCareerTabSyncNonce((n) => n + 1);
      }
      setActivePhase(action.phase as ActivePhase);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [clearRouteHash]
  );

  const navigateTarget = useCallback(
    (target: string) => {
      const action = resolveMenuNavigationAction(
        { targetType: 'PHASE', targetValue: target },
        pages,
        {
          isSignedIn: Boolean(user),
          isAdmin,
          effectiveRole,
          canSeeAdminOrEmployerMenu,
          canSeeSeekerCareerHub,
        }
      );
      executeNavigationAction(action);
    },
    [
      pages,
      user,
      isAdmin,
      effectiveRole,
      canSeeAdminOrEmployerMenu,
      canSeeSeekerCareerHub,
      executeNavigationAction,
    ]
  );

  const handleMenuItemClick = useCallback(
    (item: Pick<SiteMenuItem, 'id' | 'targetType' | 'targetValue'>) => {
      const action = resolveMenuNavigationAction(item, pages, {
        isSignedIn: Boolean(user),
        isAdmin,
        effectiveRole,
        canSeeAdminOrEmployerMenu,
        canSeeSeekerCareerHub,
      });
      executeNavigationAction(action);
    },
    [
      pages,
      user,
      isAdmin,
      effectiveRole,
      canSeeAdminOrEmployerMenu,
      canSeeSeekerCareerHub,
      executeNavigationAction,
    ]
  );

  const handleOpenLiveSlug = (slug: string, kind: CmsPageKind) => {
    clearRouteHash();
    if (kind === 'POST' || slug === 'blog') {
      setActivePhase('blog');
    } else if (slug === 'home') {
      setActivePhase('home');
    } else {
      setSelectedCmsSlug(slug);
      setActivePhase('cms-page');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const effectiveMenuItems = useMemo(() => {
    const authState = {
      isSignedIn: Boolean(user),
      isAdmin,
      effectiveRole,
    };
    return mergeMenuItemsWithShowInMenuPages(menus.items, pages).filter(
      (item) => item.visible && canAccessMenuItem(item, authState)
    );
  }, [menus.items, pages, user, isAdmin, effectiveRole]);

  const activeCustomPage = useMemo(() => {
    if (!selectedCmsSlug) return null;
    return pages.find((p) => p.slug === selectedCmsSlug) ?? null;
  }, [pages, selectedCmsSlug]);

  const handlePrimaryCta = () => {
    if (activePhase === 'home') {
      if (!user || !user.emailVerified) {
        setActivePhase('phase4');
        setTimeout(() => scrollToSection('auth-panel'), 60);
      } else {
        scrollToSection('home-browse-jobs');
      }
      return;
    }
    if (activePhase === 'blog' || activePhase === 'cms-page') {
      setActivePhase('phase5');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (activePhase === 'settings') {
      window.location.hash = '#settings-firebase';
      scrollToSection('settings-firebase');
      return;
    }
    if (activePhase === 'phase9') {
      scrollToSection('admin-users');
      return;
    }
    if (activePhase === 'phase8') {
      scrollToSection('assessments-catalog');
      return;
    }
    if (activePhase === 'career-hub') {
      setActivePhase('phase5');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (activePhase === 'resume-bank') {
      scrollToSection('resume-bank-sheet');
      return;
    }
    if (activePhase === 'phase7') {
      scrollToSection(effectiveRole === 'JOB_SEEKER' ? 'messaging-center' : 'talent-directory');
      return;
    }
    if (activePhase === 'phase6') {
      scrollToSection(effectiveRole === 'EMPLOYER' ? 'cv-screening' : 'resume-upload');
      return;
    }
    if (activePhase === 'phase5') {
      scrollToSection(effectiveRole === 'EMPLOYER' ? 'employer-jobs' : 'job-feed');
      return;
    }
    if (activePhase === 'phase4') {
      scrollToSection(user ? 'onboarding' : 'auth-panel');
      return;
    }
    if (activePhase === 'phase3') {
      void import('../prisma/schema.prisma?raw').then(({ default: schemaText }) => {
        const blob = new Blob([schemaText], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'schema.prisma';
        a.click();
        URL.revokeObjectURL(url);
        pushToast({
          tone: 'success',
          title: lang === 'en' ? 'Schema exported' : 'تم تصدير المخطط',
          message: 'schema.prisma',
        });
      });
      return;
    }
    if (activePhase === 'phase1' && isAdmin) {
      const lines = [
        '# BuildHire — Platform Architecture & Domain Specification',
        '',
        '## 1. Sitemap',
        ...SITEMAP_ROUTES.map(
          (r) => `- \`${r.path}\` (${r.access}) — ${r.title.en}: ${r.description.en}`
        ),
        '',
        '## 2. User Flows',
        ...USER_FLOWS.flatMap((f) => [
          `### ${f.title.en}`,
          ...f.steps.map(
            (s) => `${s.stepNumber}. **${s.title.en}**: ${s.detail.en} -> _${s.systemOutcome.en}_`
          ),
          '',
        ]),
        '## 3. Role & Permission Matrix',
        '| Capability | Guest | Seeker | Viewer | Recruiter | Owner | Admin |',
        '| --- | --- | --- | --- | --- | --- | --- |',
        ...PERMISSION_MATRIX.map(
          (p) =>
            `| ${p.capability.en} | ${p.guest} | ${p.seeker} | ${p.viewer} | ${p.recruiter} | ${p.owner} | ${p.admin} |`
        ),
        '',
        '## 4. Mermaid ER Diagram',
        '```mermaid',
        MERMAID_ER_DIAGRAM,
        '```',
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'buildhire-architecture-spec.md';
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const cssTokens = `:root { --primary: ${branding.primaryColor}; --steel: ${branding.secondaryColor}; }`;
    const blob = new Blob([cssTokens], { type: 'text/css;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'buildhire-tokens.css';
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      tone: 'success',
      title: lang === 'en' ? 'Tokens exported' : 'تم تصدير الرموز',
      message: 'buildhire-tokens.css',
    });
  };

  const navLinks =
    activePhase === 'home'
      ? [
          { href: '#home-latest-jobs', label: { en: 'Latest Jobs', ar: 'أحدث الوظائف' } },
          { href: '#home-career-levels', label: { en: 'Career Levels', ar: 'المستويات' } },
          { href: '#home-categories', label: { en: 'Categories', ar: 'التخصصات' } },
          { href: '#home-browse-jobs', label: { en: 'Browse Jobs', ar: 'تصفح الوظائف' } },
        ]
      : activePhase === 'blog' || activePhase === 'cms-page'
        ? [
            { href: '#top', label: { en: 'Top', ar: 'الأعلى' } },
          ]
        : activePhase === 'settings'
          ? [
              { href: '#settings-firebase', label: { en: 'Firebase', ar: 'Firebase' } },
              { href: '#settings-google', label: { en: 'Google', ar: 'Google' } },
              { href: '#settings-social', label: { en: 'Social', ar: 'التواصل' } },
              { href: '#settings-rbac', label: { en: 'Roles & RBAC', ar: 'الأدوار والصلاحيات' } },
              { href: '#settings-ai', label: { en: 'AI Engine', ar: 'الذكاء الاصطناعي' } },
              { href: '#settings-secrets', label: { en: 'Secrets', ar: 'الأسرار' } },
            ]
          : activePhase === 'phase9'
            ? [
                { href: '#admin-users', label: { en: 'Users', ar: 'المستخدمون' } },
                { href: '#admin-seekers', label: { en: 'Seeker Profiles', ar: 'ملفات الباحثين' } },
                { href: '#admin-employers', label: { en: 'Employers', ar: 'الشركات' } },
                { href: '#admin-jobs', label: { en: 'Moderation', ar: 'المراجعة' } },
                { href: '#admin-cms', label: { en: 'CMS', ar: 'المحتوى' } },
                { href: '#admin-settings', label: { en: 'Settings', ar: 'الإعدادات' } },
              ]
            : activePhase === 'phase8'
              ? [
                  { href: '#assessments-catalog', label: { en: 'Test Catalog', ar: 'دليل الاختبارات' } },
                  { href: '#certificates', label: { en: 'Certificates & Lookup', ar: 'الشهادات والتحقق' } },
                  { href: '#admin-question-bank', label: { en: 'Question Bank', ar: 'بنك الأسئلة' } },
                ]
              : activePhase === 'career-hub' && canSeeSeekerCareerHub
                ? [
                    { href: '#career-applications', label: { en: 'Applications', ar: 'طلباتي' } },
                    { href: '#career-inbox', label: { en: 'Inbox & Invites', ar: 'الدعوات والرسائل' } },
                    { href: '#career-saved', label: { en: 'Saved Jobs', ar: 'المحفوظة' } },
                    { href: '#career-alerts', label: { en: 'Job Alerts', ar: 'تنبيهات الوظائف' } },
                  ]
              : activePhase === 'resume-bank' && canSeeAdminOrEmployerMenu
                ? [
                    { href: '#resume-bank-seekers', label: { en: 'Job Seeker Resumes', ar: 'سير الباحثين' } },
                    { href: '#resume-bank-employers', label: { en: 'Employer Uploads', ar: 'مرفوعات الشركات' } },
                    { href: '#resume-bank-sheet', label: { en: 'Extracted Sheet', ar: 'الجدول المستخرج' } },
                  ]
              : activePhase === 'phase7' && canSeeAdminOrEmployerMenu
                ? [
                    { href: '#talent-directory', label: { en: 'Talent Search', ar: 'البحث عن الكفاءات' } },
                    { href: '#messaging-workspace', label: { en: 'Messaging & Invites', ar: 'المراسلات والدعوات' } },
                    { href: '#pipeline-board', label: { en: 'Hiring Pipeline', ar: 'مراحل التوظيف' } },
                    { href: '#interview-monitor', label: { en: 'Interview Monitor', ar: 'متابعة المقابلات' } },
                  ]
                : activePhase === 'phase6'
                  ? [
                      ...(canSeeAdminOrEmployerMenu
                        ? [
                            { href: '#live-excel-extractor', label: { en: 'Live Excel (AI)', ar: 'جدول Excel (AI)' } },
                            { href: '#cv-screening', label: { en: 'Employer Screening', ar: 'فرز المرشحين' } },
                          ]
                        : []),
                      ...(effectiveRole !== 'EMPLOYER' || isAdmin
                        ? [
                            { href: '#resume-upload', label: { en: 'Upload & Parse CV', ar: 'رفع وتحليل السيرة' } },
                            { href: '#ats-builder', label: { en: 'ATS Builder & Audit', ar: 'منشئ وفحص ATS' } },
                          ]
                        : []),
                      ...(!canSeeAdminOrEmployerMenu
                        ? [{ href: '#cv-screening', label: { en: 'Employer Screening', ar: 'فرز المرشحين' } }]
                        : []),
                    ]
                  : activePhase === 'phase5'
                    ? [
                        { href: '#job-feed', label: { en: 'Job Feed', ar: 'قائمة الوظائف' } },
                        { href: '#salary-trends', label: { en: 'Salary Trends', ar: 'اتجاهات الرواتب' } },
                        { href: '#job-detail', label: { en: 'Apply & Share', ar: 'التقديم والمشاركة' } },
                        { href: '#employer-jobs', label: { en: 'Employer Console', ar: 'إدارة أصحاب العمل' } },
                      ]
                    : activePhase === 'phase4'
                      ? [
                          { href: '#auth-panel', label: { en: 'Authentication', ar: 'المصادقة' } },
                          { href: '#onboarding', label: { en: 'Role Onboarding', ar: 'إعداد الحساب' } },
                        ]
                      : activePhase === 'phase3'
                        ? [{ href: '#database', label: { en: 'Schema & Seed', ar: 'المخطط والبيانات' } }]
                        : activePhase === 'phase2'
                          ? [
                              { href: '#tokens', label: { en: 'Tokens', ar: 'الرموز' } },
                              { href: '#components', label: { en: 'Components', ar: 'المكونات' } },
                              { href: '#layouts', label: { en: 'Grids & Mockups', ar: 'الشبكات والنماذج' } },
                            ]
                          : [
                              { href: '#sitemap', label: UI_COPY.nav.sitemap },
                              { href: '#flows', label: UI_COPY.nav.flows },
                              { href: '#permissions', label: UI_COPY.nav.permissions },
                              { href: '#er-model', label: UI_COPY.nav.erModel },
                            ];

  const logoBoxSize =
    branding.logoSize === 'sm' ? 'h-6 w-6' : branding.logoSize === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const logoImageSrc = resolveCmsMediaUrl(branding.logoImageUrl);
  const siteTitleText =
    (lang === 'ar' ? branding.siteNameAr || branding.siteNameEn : branding.siteNameEn) || UI_COPY.brand;

  const handlePrimaryNavClick = (href: string) => {
    const id = href.startsWith('#') ? href.slice(1) : href;
    if (!id || id === 'top') {
      clearRouteHash();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (activePhase === 'home') {
      if (id === 'home-career-levels') {
        setHomeDiscoveryTab('level');
        setHomeDiscoverySyncNonce((n) => n + 1);
        window.setTimeout(() => scrollToSection('home-discovery'), 60);
        return;
      }
      if (id === 'home-categories') {
        setHomeDiscoveryTab('specialty');
        setHomeDiscoverySyncNonce((n) => n + 1);
        window.setTimeout(() => scrollToSection('home-discovery'), 60);
        return;
      }
    }

    const adminSectionToTab: Record<string, AdminTab> = {
      'admin-users': 'users',
      'admin-seekers': 'seekers',
      'admin-employers': 'employers',
      'admin-jobs': 'jobs',
      'admin-cms': 'cms',
      'admin-settings': 'settings',
    };
    if (activePhase === 'phase9' && id in adminSectionToTab) {
      setAdminInitialTab(adminSectionToTab[id]);
      setAdminTabSyncNonce((n) => n + 1);
      window.setTimeout(() => scrollToSection(id), 80);
      return;
    }

    const careerSectionToTab: Record<string, CareerHubTab> = {
      'career-applications': 'applications',
      'career-inbox': 'inbox',
      'career-saved': 'saved',
      'career-alerts': 'alerts',
    };
    if (activePhase === 'career-hub' && id in careerSectionToTab) {
      setCareerInitialTab(careerSectionToTab[id]);
      setCareerTabSyncNonce((n) => n + 1);
      window.setTimeout(() => scrollToSection(id), 80);
      return;
    }

    if (activePhase === 'phase6' && (id === 'resume-upload' || id === 'ats-builder')) {
      setResumeStudioTab(id === 'resume-upload' ? 'upload' : 'manual');
      setResumeStudioSyncNonce((n) => n + 1);
      window.setTimeout(() => scrollToSection(id), 80);
      return;
    }

    scrollToSection(id);
  };

  const brandElement = (
    <a
      href="#top"
      onClick={(e) => {
        e.preventDefault();
        clearRouteHash();
        setActivePhase('home');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      className="flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-foreground whitespace-nowrap shrink-0"
    >
      {branding.logoType === 'IMAGE' && logoImageSrc ? (
        <img
          src={logoImageSrc}
          alt={siteTitleText}
          className={`${logoBoxSize} rounded-md object-contain`}
        />
      ) : branding.logoType === 'ICON' ? (
        <span className={`${logoBoxSize} flex items-center justify-center rounded-lg bg-primary text-primary-foreground`}>
          <CmsIconRenderer name={branding.logoIcon} className="h-4 w-4" />
        </span>
      ) : null}
      <span>{siteTitleText}</span>
    </a>
  );

  const navElement = (
    <nav
      aria-label={lang === 'en' ? 'Primary navigation' : 'التنقل الرئيسي'}
      className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground"
    >
      {navLinks.map((link) => (
        <a
          key={link.href}
          href={link.href}
          onClick={(e) => {
            e.preventDefault();
            handlePrimaryNavClick(link.href);
          }}
          className="whitespace-nowrap shrink-0 underline-offset-4 hover:text-foreground hover:underline"
        >
          {link.label[lang]}
        </a>
      ))}
    </nav>
  );

  const actionsElement = (
    <div className="flex items-center gap-2 shrink-0">
      <Button size="sm" onClick={handlePrimaryCta}>
        {activePhase === 'home' ? (
          !user || !user.emailVerified ? (
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
          )
        ) : activePhase === 'blog' ? (
          <Newspaper className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'cms-page' ? (
          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'settings' ? (
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'phase9' ? (
          <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'phase8' ? (
          <Award className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'career-hub' ? (
          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'resume-bank' ? (
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'phase7' ? (
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'phase6' ? (
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'phase5' ? (
          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
        ) : activePhase === 'phase4' ? (
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>
          {activePhase === 'home'
            ? !user || !user.emailVerified
              ? lang === 'en'
                ? 'Sign In / Register'
                : 'دخول / تسجيل'
              : lang === 'en'
                ? 'Browse Jobs'
                : 'تصفح الوظائف'
            : activePhase === 'blog' || activePhase === 'cms-page'
              ? lang === 'en'
                ? 'Explore Jobs'
                : 'تصفح الوظائف'
              : activePhase === 'settings'
                ? lang === 'en'
                  ? 'Settings & Guides'
                  : 'الإعدادات والأدلة'
                : activePhase === 'phase9'
                  ? lang === 'en'
                    ? 'Admin Console'
                    : 'لوحة المدير'
                  : activePhase === 'phase8'
                    ? lang === 'en'
                      ? 'Take Assessment'
                      : 'بدء التقييم'
                    : activePhase === 'career-hub'
                      ? lang === 'en'
                        ? 'Browse Jobs'
                        : 'تصفح الوظائف'
                      : activePhase === 'resume-bank'
                        ? lang === 'en'
                          ? 'Extracted Sheet'
                          : 'الجدول المستخرج'
                      : activePhase === 'phase7'
                        ? effectiveRole === 'JOB_SEEKER'
                          ? lang === 'en'
                            ? 'Messages & Invites'
                            : 'الرسائل والدعوات'
                          : lang === 'en'
                            ? 'Search Talent'
                            : 'بحث الكفاءات'
                      : activePhase === 'phase6'
                        ? effectiveRole === 'EMPLOYER'
                          ? lang === 'en'
                            ? 'Screen CVs'
                            : 'فرز السير'
                          : lang === 'en'
                            ? 'Upload & Parse CV'
                            : 'رفع وتحليل السيرة'
                        : activePhase === 'phase5'
                          ? effectiveRole === 'EMPLOYER'
                            ? lang === 'en'
                              ? 'Post a Job'
                              : 'نشر وظيفة'
                            : lang === 'en'
                              ? 'Browse Jobs'
                              : 'تصفح الوظائف'
                          : activePhase === 'phase4'
                            ? user
                              ? `${effectiveRole ?? 'MEMBER'} · ${lang === 'en' ? 'Onboarding' : 'الإعداد'}`
                              : lang === 'en'
                                ? 'Sign In / Register'
                                : 'دخول / تسجيل'
                            : activePhase === 'phase3'
                              ? lang === 'en'
                                ? 'Export schema.prisma'
                                : 'تصدير schema.prisma'
                              : activePhase === 'phase2'
                                ? lang === 'en'
                                  ? 'Export Tokens CSS'
                                  : 'تصدير CSS'
                                : UI_COPY.exportAction[lang]}
        </span>
      </Button>

      {user && (
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void handleSignOut()}
          title={user.email ?? undefined}
          aria-label={lang === 'en' ? 'Sign out' : 'تسجيل الخروج'}
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{lang === 'en' ? 'Sign Out' : 'تسجيل الخروج'}</span>
        </Button>
      )}
    </div>
  );

  const handleExitPublicProfile = useCallback(
    (targetPhase: 'home' | 'phase4' | 'phase6' | 'phase7' = 'home') => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('profile');
        if (url.hash.startsWith('#profile-')) {
          url.hash = '';
        }
        if (url.pathname.startsWith('/profile/')) {
          url.pathname = '/';
        }
        const qs = url.searchParams.toString();
        window.history.pushState({}, '', `${url.pathname}${qs ? `?${qs}` : ''}`);
      } catch {
        // Safe fallback
      }
      setActiveProfileParam(null);
      setActivePhase(targetPhase);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleExitSharedJob = useCallback(
    (targetPhase: 'home' | 'phase4' | 'phase5' | 'career-hub' = 'home') => {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('job');
        url.searchParams.delete('utm_source');
        url.searchParams.delete('utm_medium');
        url.searchParams.delete('utm_campaign');
        if (url.hash.startsWith('#job-')) {
          url.hash = '';
        }
        if (url.pathname.match(/^\/jobs?\//i)) {
          url.pathname = '/';
        }
        const qs = url.searchParams.toString();
        window.history.pushState({}, '', `${url.pathname}${qs ? `?${qs}` : ''}`);
      } catch {
        // Safe fallback
      }
      setActiveSharedJobParam(null);
      setActiveSharedCampaignJobId(null);
      setActivePhase(targetPhase);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  if (activePhase === 'public-profile' && activeProfileParam) {
    return (
      <>
        <Suspense
          fallback={
            <div className="mx-auto max-w-6xl space-y-6 px-6 py-12">
              <Skeleton className="h-44 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          }
        >
          <PublicSeekerProfilePage
            profileParam={activeProfileParam}
            lang={lang}
            darkMode={darkMode}
            onToggleLang={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            onBackToApp={handleExitPublicProfile}
            onPushToast={pushToast}
          />
        </Suspense>
        <ToastStack
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
        />
      </>
    );
  }

  if (activePhase === 'shared-job' && (activeSharedJobParam || activeSharedCampaignJobId)) {
    return (
      <>
        <Suspense
          fallback={
            <div className="mx-auto max-w-7xl space-y-6 px-6 py-12">
              <Skeleton className="h-14 w-full" />
              <div className="grid gap-6 lg:grid-cols-12">
                <Skeleton className="h-[520px] w-full lg:col-span-4" />
                <Skeleton className="h-[520px] w-full lg:col-span-8" />
              </div>
            </div>
          }
        >
          <SharedJobPage
            jobParam={activeSharedJobParam || activeSharedCampaignJobId || ''}
            campaignJobId={activeSharedCampaignJobId}
            lang={lang}
            darkMode={darkMode}
            onToggleLang={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
            onToggleDarkMode={() => setDarkMode((prev) => !prev)}
            onBackToApp={handleExitSharedJob}
            onPushToast={pushToast}
          />
        </Suspense>
        <ToastStack
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors">
      <header
        className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-sm"
        style={!darkMode && branding.headerBgColor ? { backgroundColor: branding.headerBgColor } : undefined}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:flex-nowrap sm:gap-8 sm:px-6 sm:py-4">
          {branding.logoPosition === 'left' && (
            <>
              {brandElement}
              {navElement}
              {actionsElement}
            </>
          )}
          {branding.logoPosition === 'center' && (
            <>
              {navElement}
              {brandElement}
              {actionsElement}
            </>
          )}
          {branding.logoPosition === 'right' && (
            <>
              {actionsElement}
              {navElement}
              {brandElement}
            </>
          )}
        </div>
      </header>

      <main id="top">
        <div
          className={
            activePhase === 'home' || activePhase === 'blog' || activePhase === 'cms-page'
              ? 'border-b border-border bg-card/60'
              : 'blueprint-grid border-b border-border'
          }
        >
          <div
            className={`mx-auto max-w-7xl px-6 ${
              activePhase === 'home' || activePhase === 'blog' || activePhase === 'cms-page'
                ? 'py-3'
                : 'py-10 lg:py-14'
            }`}
          >
            <div
              className={`${
                activePhase === 'home' || activePhase === 'blog' || activePhase === 'cms-page'
                  ? 'flex flex-wrap items-center justify-between gap-4'
                  : 'mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4'
              }`}
            >
              <div
                role="tablist"
                aria-label={lang === 'en' ? 'Main menu' : 'القائمة الرئيسية'}
                className="no-scrollbar flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-lg border border-border bg-secondary p-1 md:flex-wrap md:overflow-visible"
              >
                {effectiveMenuItems.map((tab) => {
                  const isExternal = tab.targetType === 'EXTERNAL_URL';
                  const isSelected =
                    (tab.targetType === 'PHASE' && activePhase === tab.targetValue) ||
                    (tab.targetType === 'BLOG' && activePhase === 'blog') ||
                    (tab.targetType === 'CMS_PAGE' &&
                      activePhase === 'cms-page' &&
                      selectedCmsSlug === tab.targetValue);

                  if (isExternal) {
                    const safeHref = sanitizeSafeUrl(tab.targetValue, false);
                    return (
                      <a
                        key={tab.id}
                        href={safeHref || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-10 items-center whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground md:min-h-0"
                      >
                        {lang === 'en' ? tab.labelEn : tab.labelAr}
                      </a>
                    );
                  }

                  const liveBadgeCount =
                    tab.id === 'menu-career-hub' || tab.targetValue === 'career-hub'
                      ? unreadThreadCount + pendingInviteCount
                      : tab.id === 'menu-talent' || tab.targetValue === 'phase7'
                        ? unreadThreadCount
                        : 0;

                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => handleMenuItemClick(tab)}
                      className={`inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors md:min-h-0 ${
                        isSelected
                          ? 'bg-card text-foreground shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <span>{lang === 'en' ? tab.labelEn : tab.labelAr}</span>
                      {liveBadgeCount > 0 && (
                        <span
                          aria-label={
                            lang === 'en'
                              ? `${liveBadgeCount} unread items`
                              : `${liveBadgeCount} إشعارات غير مقروءة`
                          }
                          className="inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-primary-foreground tabular-nums"
                        >
                          {liveBadgeCount > 99 ? '99+' : liveBadgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
                >
                  <Languages className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  <span>{lang === 'en' ? 'العربية (RTL)' : 'English (LTR)'}</span>
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  aria-label={lang === 'en' ? 'Toggle color theme' : 'تبديل المظهر'}
                  onClick={() => setDarkMode(!darkMode)}
                >
                  {darkMode ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  )}
                  <span>
                    {darkMode
                      ? lang === 'en'
                        ? 'Light'
                        : 'نهاري'
                      : lang === 'en'
                        ? 'Dark'
                        : 'ليلي'}
                  </span>
                </Button>
              </div>
            </div>

            <ProfileCompletionBar
              lang={lang}
              activePhase={
                activePhase === 'blog' ||
                activePhase === 'cms-page' ||
                activePhase === 'career-hub' ||
                activePhase === 'resume-bank' ||
                activePhase === 'public-profile' ||
                activePhase === 'shared-job'
                  ? 'home'
                  : activePhase
              }
              onNavigate={(phase, sectionId) => {
                clearRouteHash();
                if (phase === 'phase6' && (sectionId === 'resume-upload' || sectionId === 'ats-builder')) {
                  setResumeStudioTab(sectionId === 'resume-upload' ? 'upload' : 'manual');
                  setResumeStudioSyncNonce((n) => n + 1);
                }
                setActivePhase(phase);
                setTimeout(() => scrollToSection(sectionId), 80);
              }}
            />

            {activePhase === 'home' || activePhase === 'blog' || activePhase === 'cms-page' ? null : activePhase === 'settings' ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Platform Settings · Firebase, Google, Social Media, RBAC & AI Setup Guides'
                    : 'إعدادات المنصة · أدلة الربط خطوة بخطوة وصلاحيات الأدوار والذكاء الاصطناعي'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Integrations, Access Control & Step-by-Step Setup Guides'
                    : 'إعدادات التكامل والصلاحيات وأدلة التشغيل خطوة بخطوة'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Configure Firebase connectivity, Google OAuth & analytics, Social Media job distribution channels, 4-role permissions (Admin, Employer, Job Seeker, Blogger), and server-side Gemini AI scoring with guided checklists.'
                    : 'اضبط اتصال Firebase، ومصادقة وتحليلات Google، وقنوات النشر الاجتماعي، وصلاحيات الأدوار الأربعة (المدير، صاحب العمل، الباحث عن عمل، المدون)، وإعدادات الذكاء الاصطناعي عبر Gemini مع أدلة تشغيل خطوة بخطوة.'}
                </p>
              </div>
            ) : activePhase === 'phase9' ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Admin Console · Operations, Moderation, Settings & Website CMS Studio'
                    : 'لوحة تحكم المدير · العمليات والمراجعة والإعدادات ونظام إدارة المحتوى المتكامل'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Platform Operations, Moderation & Website CMS Studio'
                    : 'مركز إدارة المنصة والمراجعة واستوديو بناء الموقع'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Manage roles, employer verification, job moderation, dropdown lists, and platform settings; design custom pages with templates and visual blocks; and customize your website menus, blog, logo, and colors.'
                    : 'أدر الأدوار والشركات والوظائف والقوائم المنسدلة وإعدادات المنصة، وصمم صفحات مخصصة بالقوالب والكتل المرئية، وعدّل قوائم الموقع والمدونة والشعار والألوان.'}
                </p>
              </div>
            ) : activePhase === 'phase8' ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Assessments · CEFR English & Technical Exams, Timed Sessions & Certificates'
                    : 'الاختبارات · تقييم اللغة الإنجليزية (CEFR) والمهارات الفنية والشهادات الموثقة'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Assessment Center & Verified Credentials'
                    : 'مركز الاختبارات وإصدار الشهادات المعتمدة'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Complete timed, randomized exams for English proficiency (CEFR A1–C2), cognitive aptitude, Excel, AutoCAD, Revit, and Primavera P6 with instant automated grading, verifiable certificates, and an Admin Question Bank.'
                    : 'أدِّ اختبارات مؤقتة وعشوائية للغة الإنجليزية (CEFR A1–C2) والقدرات الذهنية وإكسل وأوتوكاد وريفيت وبريمافيرا مع تصحيح فوري وشهادات قابلة للتحقق ولوحة إدارة بنك الأسئلة.'}
                </p>
              </div>
            ) : activePhase === 'career-hub' && canSeeSeekerCareerHub ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Job Seeker Career Hub · Applications, Invitations, Saved Jobs & Alerts'
                    : 'المركز الوظيفي للباحث عن عمل · متابعة الطلبات والدعوات والمحفوظات والتنبيهات'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Your Applications, Employer Invites & Job Alerts'
                    : 'لوحة متابعة طلبات التقديم ودعوات الشركات والتنبيهات'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Track live hiring progress for each application, respond to employer invitations and direct messages, organize bookmarked openings, and receive email alerts matching your specialization, Egypt city, and minimum package.'
                    : 'تابع مراحل التقديم خطوة بخطوة، واستجب لدعوات ورسائل أصحاب العمل، وأدر الوظائف المحفوظة، واشترك في تنبيهات بريدية مخصصة حسب التخصص والمدينة والراتب.'}
                </p>
              </div>
            ) : activePhase === 'resume-bank' && canSeeAdminOrEmployerMenu ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Resume Bank · Job Seeker CVs, Employer Uploads, PDF Viewer & Google Sheets Extraction'
                    : 'بنك السير الذاتية · سير الباحثين، مرفوعات أصحاب العمل، عارض PDF والاستخراج الذكي'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Shared Resume Bank & AI Data Extraction Sheet'
                    : 'بنك السير الذاتية المشترك وجدول الاستخراج الذكي'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Browse job seeker resumes alongside manually uploaded company CVs, preview or download any CV as PDF inside the built-in viewer, and extract structured candidate profiles with Claude Sonnet 5.5 (Medium) into a live Google Sheets table.'
                    : 'تصفح السير الذاتية للباحثين عن عمل ومرفوعات الشركات في مكان واحد، استعرض وحمّل أي سيرة بصيغة PDF عبر العارض المدمج، واستخرج البيانات المصنفة إلى جدول تفاعلي مع إمكانية التصدير إلى Excel.'}
                </p>
              </div>
            ) : activePhase === 'phase7' && canSeeAdminOrEmployerMenu ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Talent & Pipeline · Candidate Search, Direct Messaging & Hiring Stages'
                    : 'المواهب والتوظيف · البحث عن الكفاءات والمراسلات المباشرة ومراحل التوظيف'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Construction Talent Search, Job Invitations & Pipeline'
                    : 'البحث عن كفاءات البناء ودعوات التقديم ولوحة التوظيف'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Filter candidate profiles by specialization, OSHA/NEBOSH/PMP/CIPS certifications, and availability, invite matches to active jobs, message directly in Firestore threads, and move applicants through hiring stages.'
                    : 'ابحث في ملفات الكفاءات حسب التخصص والشهادات وحالة التوافر، أرسل دعوات التقديم للوظائف النشطة، وتواصل عبر محادثات محمية.'}
                </p>
              </div>
            ) : activePhase === 'phase6' ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Resume Studio · Upload/Parsing, Resume Builder + ATS Checker & CV Screening'
                    : 'استوديو السيرة الذاتية · رفع وتحليل السيرة الذاتية، منشئ وفاحص ATS وفرز المرشحين'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'AI Resume Studio, ATS Optimizer & Employer CV Screening'
                    : 'استوديو السيرة الذاتية وفحص التوافق بالذكاء الاصطناعي'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Upload PDF/DOCX CVs for magic-byte verification, binary archival, and Gemini AI JSON extraction, sync skills to your profile, score ATS readiness against construction & site-office roles, and run employer CV match screening.'
                    : 'ارفع ملفات PDF أو DOCX لفحص الأمان وحفظ النسخة الأصلية واستخراج البيانات إلى JSON عبر Gemini، وقم بمطابقة الكلمات المفتاحية والشهادات وفرز المرشحين.'}
                </p>
              </div>
            ) : activePhase === 'phase5' ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Jobs Marketplace · Search Filters, Applications, Employer Console & Social Sharing'
                    : 'سوق الوظائف · قائمة الوظائف والبحث والتقديم وإدارة أصحاب العمل والمشاركة'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Construction & Site-Office Job Marketplace'
                    : 'سوق وظائف قطاع الإنشاءات والإدارة الهندسية'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Browse, filter, and paginate live postings across trades, engineering, HSE, HR, accounting, procurement, and office support, submit applications with saved CV attachments and UTM attribution, and export 1080×1080 or 1080×1920 social story cards.'
                    : 'تصفح وابحث في الوظائف الميدانية والهندسية والإدارية والمحاسبية، قدّم طلبات التوظيف مع إرفاق السيرة الذاتية، وأنشئ بطاقات مشاركة اجتماعية مزودة برمز QR وتتبع UTM.'}
                </p>
              </div>
            ) : activePhase === 'phase4' ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Account & Onboarding · Firebase Authentication, Verification & Role Profiles'
                    : 'الحساب وإعداد الملف · المصادقة والتحقق وإعداد حساب الباحث عن عمل وصاحب العمل'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Role-Aware Authentication & Construction Onboarding'
                    : 'المصادقة المبنية على الأدوار وإعداد ملفات قطاع الإنشاءات'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Separate registration, email verification, password reset, Google Sign-In, and protected onboarding workflows for Job Seekers (field, engineering, HR, accounting, procurement, admin/office support) and Employers.'
                    : 'تسجيل منفصل، تفعيل البريد الإلكتروني، استعادة كلمة المرور، الدخول عبر Google، ومعالجات إعداد الحساب للباحثين عن عمل وأصحاب العمل مع حفظ مباشر في Firestore.'}
                </p>
              </div>
            ) : activePhase === 'phase3' && isAdmin ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Admin Architecture · Database Schema, Migrations & Seed Data'
                    : 'هندسة المدير · مخطط قاعدة البيانات والترحيلات والبيانات الأساسية'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Normalized PostgreSQL Schema & Live Firestore Persistence'
                    : 'مخطط PostgreSQL المعياري وقاعدة البيانات الحية'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Includes all user roles, field trades, engineering, HR, accounting, procurement, administrative assistant, and office support specializations, soft deletes, enums, tsvector GIN indexes, and hardened security rules.'
                    : 'يشمل جميع الأدوار والتخصصات الميدانية والإدارية والمحاسبية والمشتريات، والحذف المنطقي، وفهارس GIN، وقواعد الأمان.'}
                </p>
              </div>
            ) : activePhase === 'phase2' && isAdmin ? (
              <div className="max-w-3xl space-y-4">
                <p className="text-xs font-medium text-primary">
                  {lang === 'en'
                    ? 'Admin Design Tokens · UI Component System & LTR/RTL Grids'
                    : 'رموز التصميم · مكتبة المكونات والشبكات ثنائية الاتجاه'}
                </p>
                <h1
                  className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                  style={{ textWrap: 'balance' }}
                >
                  {lang === 'en'
                    ? 'Architectural Blueprint Design System for BuildHire'
                    : 'نظام التصميم الهندسي لمنصة BuildHire'}
                </h1>
                <p className="text-base leading-relaxed text-muted-foreground">
                  {lang === 'en'
                    ? 'Slate & Safety-Orange tokens, bilingual EN/AR typography, accessible UI primitives, and logical LTR/RTL grid layouts with live key page mockups.'
                    : 'رموز الإردواز والبرتقالي الهندسي، خطوط عربية وإنجليزية متناسقة، مكتبة مكونات تفاعلية، وشبكات تخطيط تدعم LTR و RTL مع نماذج الصفحات الرئيسية.'}
                </p>
              </div>
            ) : activePhase === 'phase1' && isAdmin ? (
              <>
                <div className="max-w-3xl space-y-4">
                  <p className="text-xs font-medium text-primary">{UI_COPY.phaseKicker[lang]}</p>
                  <h1
                    className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
                    style={{ textWrap: 'balance' }}
                  >
                    {UI_COPY.heroTitle[lang]}
                  </h1>
                  <p className="text-base leading-relaxed text-muted-foreground">
                    {UI_COPY.heroSubtitle[lang]}
                  </p>
                </div>

                <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
                  {UI_COPY.stats.map((stat) => (
                    <div key={stat.label.en} className="rounded-xl border border-border bg-card p-5">
                      <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                        {stat.value}
                      </p>
                      <p className="mt-1 text-xs font-medium text-muted-foreground">
                        {stat.label[lang]}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </div>

        {activePhase === 'home' ? (
          <PublicHomePage
            lang={lang}
            requestedDiscoveryTab={homeDiscoveryTab}
            discoverySyncNonce={homeDiscoverySyncNonce}
            onPushToast={pushToast}
            onJumpToAuth={() => {
              clearRouteHash();
              setActivePhase('phase4');
              setTimeout(() => scrollToSection('auth-panel'), 60);
            }}
            onOpenJobWorkspace={(jobId) => {
              clearRouteHash();
              setSelectedHomeJobId(jobId ?? null);
              setActivePhase('phase5');
              setTimeout(() => scrollToSection('job-feed'), 60);
            }}
            onOpenCareerHub={
              canSeeSeekerCareerHub
                ? () => {
                    clearRouteHash();
                    setCareerInitialTab('applications');
                    setCareerTabSyncNonce((n) => n + 1);
                    setActivePhase('career-hub');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                : undefined
            }
          />
        ) : (
          <div className="mx-auto max-w-7xl space-y-16 px-6 py-12 lg:py-16">
            <Suspense
              fallback={
                <div className="space-y-4 py-6">
                  <Skeleton className="h-8 w-64" />
                  <Skeleton className="h-32 w-full" />
                  <Skeleton className="h-48 w-full" />
                </div>
              }
            >
              {activePhase === 'blog' ? (
                <BlogPublicSection
                  lang={lang}
                  posts={pages}
                  blogSettings={blogSettings}
                  onNavigateTarget={navigateTarget}
                  onPushToast={pushToast}
                />
              ) : activePhase === 'cms-page' ? (
                activeCustomPage ? (
                  <CmsPagePublicView
                    lang={lang}
                    page={activeCustomPage}
                    onNavigateTarget={navigateTarget}
                    onPushToast={pushToast}
                  />
                ) : (
                  <EmptyState
                    icon={<FileText className="h-5 w-5" />}
                    title={lang === 'en' ? 'Page not found' : 'الصفحة غير موجودة'}
                    description={
                      lang === 'en'
                        ? 'Select another page from the menu or create it inside Admin & CMS.'
                        : 'اختر صفحة أخرى من القائمة أو أنشئها من لوحة الإدارة.'
                    }
                  />
                )
              ) : activePhase === 'career-hub' && canSeeSeekerCareerHub ? (
                <CareerHubWorkspace
                  lang={lang}
                  initialTab={careerInitialTab}
                  tabSyncNonce={careerTabSyncNonce}
                  onPushToast={pushToast}
                  onJumpToAuth={() => {
                    clearRouteHash();
                    setActivePhase('phase4');
                    setTimeout(() => scrollToSection('auth-panel'), 60);
                  }}
                  onOpenJobWorkspace={(jobId) => {
                    clearRouteHash();
                    setSelectedHomeJobId(jobId ?? null);
                    setActivePhase('phase5');
                    setTimeout(() => scrollToSection('job-feed'), 60);
                  }}
                />
              ) : activePhase === 'phase9' || activePhase === 'settings' ? (
                <AdminDashboard
                  lang={lang}
                  initialTab={activePhase === 'settings' ? 'settings' : adminInitialTab}
                  tabSyncNonce={adminTabSyncNonce}
                  initialDropdownKey={adminInitialDropdownKey}
                  initialSettingsTab={adminSettingsTab}
                  onPushToast={pushToast}
                  onOpenLiveSlug={handleOpenLiveSlug}
                  onJumpToAuth={() => {
                    clearRouteHash();
                    setActivePhase('phase4');
                    setTimeout(() => scrollToSection('auth-panel'), 60);
                  }}
                />
              ) : activePhase === 'phase8' ? (
                <AssessmentCenter
                  lang={lang}
                  onPushToast={pushToast}
                  onJumpToAuth={() => {
                    clearRouteHash();
                    setActivePhase('phase4');
                    setTimeout(() => scrollToSection('auth-panel'), 60);
                  }}
                />
              ) : activePhase === 'resume-bank' && canSeeAdminOrEmployerMenu ? (
                <ResumeBankWorkspace
                  lang={lang}
                  onPushToast={pushToast}
                  onJumpToAuth={() => {
                    clearRouteHash();
                    setActivePhase('phase4');
                    setTimeout(() => scrollToSection('auth-panel'), 60);
                  }}
                />
              ) : activePhase === 'phase7' && canSeeAdminOrEmployerMenu ? (
                <Phase7TalentWorkspace
                  lang={lang}
                  onPushToast={pushToast}
                  onJumpToAuth={() => {
                    clearRouteHash();
                    setActivePhase('phase4');
                    setTimeout(() => scrollToSection('auth-panel'), 60);
                  }}
                  onManageJobTitles={
                    isAdmin
                      ? () => {
                          clearRouteHash();
                          setAdminInitialDropdownKey('interviewJobTitles');
                          setAdminInitialTab('dropdowns');
                          setAdminTabSyncNonce((n) => n + 1);
                          setActivePhase('phase9');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      : undefined
                  }
                />
              ) : activePhase === 'phase6' ? (
                <Phase6ResumesWorkspace
                  lang={lang}
                  initialStudioTab={resumeStudioTab}
                  studioTabSyncNonce={resumeStudioSyncNonce}
                  onPushToast={pushToast}
                  onJumpToAuth={() => {
                    clearRouteHash();
                    setActivePhase('phase4');
                    setTimeout(() => scrollToSection('auth-panel'), 60);
                  }}
                />
              ) : activePhase === 'phase5' ? (
                <Phase5JobsWorkspace
                  lang={lang}
                  initialSelectedJobId={selectedHomeJobId}
                  onPushToast={pushToast}
                  onJumpToAuth={() => {
                    setActivePhase('phase4');
                    setTimeout(() => scrollToSection('auth-panel'), 60);
                  }}
                  onOpenCareerHub={
                    canSeeSeekerCareerHub
                      ? () => {
                          setCareerInitialTab('applications');
                          setActivePhase('career-hub');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      : undefined
                  }
                  onOpenInterviewMonitor={
                    canSeeAdminOrEmployerMenu
                      ? () => {
                          setActivePhase('phase7');
                          setTimeout(() => scrollToSection('interview-monitor'), 80);
                        }
                      : undefined
                  }
                />
              ) : activePhase === 'phase4' ? (
                <>
                  <section id="auth-panel" className="space-y-4">
                    <AuthForms lang={lang} onPushToast={pushToast} />
                  </section>
                  <OnboardingWizards
                    lang={lang}
                    onPushToast={pushToast}
                    onScrollToAuth={() => scrollToSection('auth-panel')}
                  />
                </>
              ) : activePhase === 'phase3' && isAdmin ? (
                <DatabaseExplorer lang={lang} onPushToast={pushToast} />
              ) : activePhase === 'phase2' && isAdmin ? (
                <>
                  <TokensShowcase lang={lang} />
                  <ComponentsShowcase lang={lang} onPushToast={pushToast} />
                  <LayoutGridsAndMockups lang={lang} />
                </>
              ) : activePhase === 'phase1' && isAdmin ? (
                <>
                  <SitemapSection lang={lang} />
                  <UserFlowsSection lang={lang} />
                  <PermissionMatrixSection lang={lang} />
                  <ErModelSection lang={lang} />
                </>
              ) : null}
            </Suspense>
          </div>
        )}
      </main>

      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {siteTitleText} ·{' '}
            {lang === 'en'
              ? branding.sloganEn ||
                'Construction Trades, Civil Engineering & Site-Office Recruitment Platform.'
              : branding.sloganAr ||
                'منصة التوظيف المتخصصة لقطاع الإنشاءات والهندسة المدنية والإدارة الهندسية.'}
          </p>
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            {effectiveMenuItems.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleMenuItemClick(item)}
                className="hover:text-foreground"
              >
                {lang === 'en' ? item.labelEn : item.labelAr}
              </button>
            ))}
          </div>
        </div>
      </footer>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((item) => item.id !== id))}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SiteConfigProvider>
          <BuildHireShell />
        </SiteConfigProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
