import {
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  Compass,
  HardHat,
  Layers,
  MapPin,
  ShieldCheck,
  TrendingUp,
  Users,
  Wrench,
} from 'lucide-react';
import type { CmsIconName } from '../../lib/cmsWebsite';

interface CmsIconRendererProps {
  name: CmsIconName | string | undefined;
  className?: string;
}

export function CmsIconRenderer({ name, className = 'h-5 w-5' }: CmsIconRendererProps) {
  switch (name) {
    case 'Building2':
      return <Building2 className={className} aria-hidden="true" />;
    case 'Compass':
      return <Compass className={className} aria-hidden="true" />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'Layers':
      return <Layers className={className} aria-hidden="true" />;
    case 'Wrench':
      return <Wrench className={className} aria-hidden="true" />;
    case 'Award':
      return <Award className={className} aria-hidden="true" />;
    case 'Briefcase':
      return <Briefcase className={className} aria-hidden="true" />;
    case 'CheckCircle2':
      return <CheckCircle2 className={className} aria-hidden="true" />;
    case 'TrendingUp':
      return <TrendingUp className={className} aria-hidden="true" />;
    case 'Users':
      return <Users className={className} aria-hidden="true" />;
    case 'MapPin':
      return <MapPin className={className} aria-hidden="true" />;
    case 'HardHat':
    default:
      return <HardHat className={className} aria-hidden="true" />;
  }
}
