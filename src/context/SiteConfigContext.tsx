import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_BLOG_SETTINGS,
  DEFAULT_BRANDING,
  DEFAULT_CMS_PAGES,
  DEFAULT_MENUS,
  sanitizeHexColor,
  type BlogSettingsConfig,
  type CmsPageDoc,
  type SiteBrandingConfig,
  type SiteMenusConfig,
} from '../lib/cmsWebsite';
import {
  DEFAULT_DROPDOWNS,
  type SiteDropdownsConfig,
} from '../lib/dropdownCatalog';
import { useAuth } from './AuthContext';
import { fetchCmsPages, fetchSiteConfig } from '../lib/cmsWebsiteFirestore';

interface SiteConfigContextValue {
  branding: SiteBrandingConfig;
  menus: SiteMenusConfig;
  blogSettings: BlogSettingsConfig;
  dropdowns: SiteDropdownsConfig;
  pages: CmsPageDoc[];
  loadingConfig: boolean;
  setBrandingLocal: React.Dispatch<React.SetStateAction<SiteBrandingConfig>>;
  setMenusLocal: React.Dispatch<React.SetStateAction<SiteMenusConfig>>;
  setBlogSettingsLocal: React.Dispatch<React.SetStateAction<BlogSettingsConfig>>;
  setDropdownsLocal: React.Dispatch<React.SetStateAction<SiteDropdownsConfig>>;
  setPagesLocal: React.Dispatch<React.SetStateAction<CmsPageDoc[]>>;
  refreshSiteConfig: () => Promise<void>;
  applyThemeToDocument: (darkMode: boolean, lang: 'en' | 'ar', previewBranding?: SiteBrandingConfig) => void;
}

const SiteConfigContext = createContext<SiteConfigContextValue | null>(null);

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (full.length !== 6) return '#ffffff';
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const toLin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  return L > 0.45 ? '#0f172a' : '#ffffff';
}

export function SiteConfigProvider({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [branding, setBranding] = useState<SiteBrandingConfig>(DEFAULT_BRANDING);
  const [menus, setMenus] = useState<SiteMenusConfig>(DEFAULT_MENUS);
  const [blogSettings, setBlogSettings] = useState<BlogSettingsConfig>(DEFAULT_BLOG_SETTINGS);
  const [dropdowns, setDropdowns] = useState<SiteDropdownsConfig>(DEFAULT_DROPDOWNS);
  const [pages, setPages] = useState<CmsPageDoc[]>(DEFAULT_CMS_PAGES);
  const [loadingConfig, setLoadingConfig] = useState(true);

  const canReadAdminCms = Boolean(!authLoading && isAdmin && user?.emailVerified);

  const refreshSiteConfig = useCallback(async () => {
    setLoadingConfig(true);
    try {
      const [config, cmsPages] = await Promise.all([
        fetchSiteConfig(),
        fetchCmsPages(canReadAdminCms),
      ]);
      setBranding(config.branding);
      setMenus(config.menus);
      setBlogSettings(config.blogSettings);
      setDropdowns(config.dropdowns);
      setPages(cmsPages);
    } catch {
      // Safe defaults already populated
    } finally {
      setLoadingConfig(false);
    }
  }, [canReadAdminCms]);

  useEffect(() => {
    if (!authLoading) {
      void refreshSiteConfig();
    }
  }, [authLoading, refreshSiteConfig]);

  const applyThemeToDocument = useCallback(
    (darkMode: boolean, lang: 'en' | 'ar', previewBranding?: SiteBrandingConfig) => {
      const active = previewBranding ?? branding;
      const root = document.documentElement;
      const primary = sanitizeHexColor(active.primaryColor, DEFAULT_BRANDING.primaryColor);
      const secondary = sanitizeHexColor(active.secondaryColor, DEFAULT_BRANDING.secondaryColor);

      root.style.setProperty('--primary', primary);
      root.style.setProperty('--ring', primary);
      root.style.setProperty('--primary-foreground', getContrastTextColor(primary));

      if (darkMode) {
        root.style.removeProperty('--background');
        root.style.removeProperty('--steel');
      } else {
        root.style.setProperty('--steel', secondary);
        const bgTint = active.backgroundTint ? sanitizeHexColor(active.backgroundTint, '') : '';
        if (bgTint) {
          root.style.setProperty('--background', bgTint);
        } else {
          root.style.removeProperty('--background');
        }
      }

      const siteTitle = lang === 'ar' ? active.siteNameAr : active.siteNameEn;
      const slogan = lang === 'ar' ? active.sloganAr : active.sloganEn;
      document.title = slogan ? `${siteTitle} — ${slogan}` : siteTitle;
    },
    [branding]
  );

  return (
    <SiteConfigContext.Provider
      value={{
        branding,
        menus,
        blogSettings,
        dropdowns,
        pages,
        loadingConfig,
        setBrandingLocal: setBranding,
        setMenusLocal: setMenus,
        setBlogSettingsLocal: setBlogSettings,
        setDropdownsLocal: setDropdowns,
        setPagesLocal: setPages,
        refreshSiteConfig,
        applyThemeToDocument,
      }}
    >
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig() {
  const ctx = useContext(SiteConfigContext);
  if (!ctx) {
    throw new Error('useSiteConfig must be used inside SiteConfigProvider');
  }
  return ctx;
}
