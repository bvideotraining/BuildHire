import heroConstructionSeekersImg from '../assets/images/hero_construction_seekers_1795815825260.jpg';
import heroConstructionSiteImg from '../assets/images/hero_construction_site_1795791609294.jpg';
import siteEngineeringOfficeImg from '../assets/images/site_engineering_office_1795791609556.jpg';
import cmsEgyptInfraImg from '../assets/images/cms_egypt_infrastructure_1795984755455.jpg';
import cmsSafetyTrainingImg from '../assets/images/cms_safety_training_1795984756517.jpg';
import { sanitizeSafeUrl } from './cmsWebsite';

export interface CmsGalleryPreset {
  id: string;
  presetKey: string;
  labelEn: string;
  labelAr: string;
  url: string;
}

export const CMS_GALLERY_PRESETS: CmsGalleryPreset[] = [
  {
    id: 'egypt-infra',
    presetKey: 'preset:egypt-infra',
    labelEn: 'Cairo Infrastructure Bridge',
    labelAr: 'مشروع بنية تحتية في القاهرة',
    url: cmsEgyptInfraImg,
  },
  {
    id: 'safety-team',
    presetKey: 'preset:safety-team',
    labelEn: 'Site Engineers & BIM Office',
    labelAr: 'فريق المهندسين والـ BIM بالموقع',
    url: cmsSafetyTrainingImg,
  },
  {
    id: 'seekers-hero',
    presetKey: 'preset:seekers-hero',
    labelEn: 'High-Rise Construction Team',
    labelAr: 'فريق الإنشاءات بالأبراج',
    url: heroConstructionSeekersImg,
  },
  {
    id: 'site-sunset',
    presetKey: 'preset:site-sunset',
    labelEn: 'Tower Crane Panorama',
    labelAr: 'بانوراما موقع الإنشاءات',
    url: heroConstructionSiteImg,
  },
  {
    id: 'engineering-office',
    presetKey: 'preset:engineering-office',
    labelEn: 'Engineering Consultancy Desk',
    labelAr: 'مكتب الاستشارات الهندسية',
    url: siteEngineeringOfficeImg,
  },
];

const PRESET_MAP: Record<string, string> = Object.fromEntries(
  CMS_GALLERY_PRESETS.map((item) => [item.presetKey, item.url])
);

export function resolveCmsMediaUrl(rawUrl: string | undefined): string {
  const safe = sanitizeSafeUrl(rawUrl);
  if (!safe) return '';
  if (safe in PRESET_MAP) {
    return PRESET_MAP[safe];
  }
  return safe;
}
