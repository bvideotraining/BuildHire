import type { Lang } from './productPlan';

export interface EgyptCityOption {
  value: string;
  en: string;
  ar: string;
}

export const EGYPT_CITIES: EgyptCityOption[] = [
  { value: 'Cairo', en: 'Cairo', ar: 'القاهرة' },
  { value: 'New Cairo', en: 'New Cairo', ar: 'القاهرة الجديدة' },
  { value: 'New Administrative Capital', en: 'New Administrative Capital', ar: 'العاصمة الإدارية الجديدة' },
  { value: 'Giza', en: 'Giza', ar: 'الجيزة' },
  { value: '6th of October', en: '6th of October', ar: '6 أكتوبر' },
  { value: 'Sheikh Zayed', en: 'Sheikh Zayed', ar: 'الشيخ زايد' },
  { value: '10th of Ramadan', en: '10th of Ramadan', ar: 'العاشر من رمضان' },
  { value: 'Obour', en: 'Obour City', ar: 'مدينة العبور' },
  { value: 'Badr City', en: 'Badr City', ar: 'مدينة بدر' },
  { value: 'Shorouk', en: 'El Shorouk', ar: 'الشروق' },
  { value: 'Alexandria', en: 'Alexandria', ar: 'الإسكندرية' },
  { value: 'Borg El Arab', en: 'Borg El Arab', ar: 'برج العرب' },
  { value: 'New Alamein', en: 'New Alamein', ar: 'العلمين الجديدة' },
  { value: 'Ain Sokhna', en: 'Ain Sokhna', ar: 'العين السخنة' },
  { value: 'Port Said', en: 'Port Said', ar: 'بورسعيد' },
  { value: 'Suez', en: 'Suez', ar: 'السويس' },
  { value: 'Ismailia', en: 'Ismailia', ar: 'الإسماعيلية' },
  { value: 'Damietta', en: 'Damietta', ar: 'دمياط' },
  { value: 'New Damietta', en: 'New Damietta', ar: 'دمياط الجديدة' },
  { value: 'Mansoura', en: 'Mansoura', ar: 'المنصورة' },
  { value: 'Tanta', en: 'Tanta', ar: 'طنطا' },
  { value: 'Zagazig', en: 'Zagazig', ar: 'الزقازيق' },
  { value: 'Benha', en: 'Benha', ar: 'بنها' },
  { value: 'Shibin El Kom', en: 'Shibin El Kom', ar: 'شبين الكوم' },
  { value: 'Kafr El Sheikh', en: 'Kafr El Sheikh', ar: 'كفر الشيخ' },
  { value: 'Damanhour', en: 'Damanhour', ar: 'دمنهور' },
  { value: 'Faiyum', en: 'Faiyum', ar: 'الفيوم' },
  { value: 'Beni Suef', en: 'Beni Suef', ar: 'بني سويف' },
  { value: 'Minya', en: 'Minya', ar: 'المنيا' },
  { value: 'Asyut', en: 'Asyut', ar: 'أسيوط' },
  { value: 'Sohag', en: 'Sohag', ar: 'سوهاج' },
  { value: 'Qena', en: 'Qena', ar: 'قنا' },
  { value: 'Luxor', en: 'Luxor', ar: 'الأقصر' },
  { value: 'Aswan', en: 'Aswan', ar: 'أسوان' },
  { value: 'Hurghada', en: 'Hurghada', ar: 'الغردقة' },
  { value: 'Sharm El Sheikh', en: 'Sharm El Sheikh', ar: 'شرم الشيخ' },
  { value: 'El Tor', en: 'El Tor', ar: 'الطور' },
  { value: 'Marsa Matrouh', en: 'Marsa Matrouh', ar: 'مرسى مطروح' },
  { value: 'El Arish', en: 'El Arish', ar: 'العريش' },
  { value: 'El Kharga', en: 'El Kharga', ar: 'الخارجة' },
];

const CITY_MAP = new Map<string, EgyptCityOption>(
  EGYPT_CITIES.map((c) => [c.value.toLowerCase(), c])
);

const CITY_ALIAS_CANONICAL: Record<string, string> = {
  'new capital': 'new administrative capital',
  'admin capital': 'new administrative capital',
  '6 october': '6th of october',
  '6th october': '6th of october',
  '10 ramadan': '10th of ramadan',
  '10th ramadan': '10th of ramadan',
  'obour city': 'obour',
  'el shorouk': 'shorouk',
  'al shorouk': 'shorouk',
};

function resolveCityOption(cityValue: string): EgyptCityOption | undefined {
  const key = cityValue.trim().toLowerCase();
  return CITY_MAP.get(key) ?? CITY_MAP.get(CITY_ALIAS_CANONICAL[key] ?? '');
}

export function getEgyptCityLabel(cityValue: string, lang: Lang): string {
  const matched = resolveCityOption(cityValue);
  if (!matched) return cityValue;
  if (lang === 'en' && !CITY_MAP.has(cityValue.trim().toLowerCase())) {
    return cityValue;
  }
  return matched[lang];
}

export function matchesEgyptCity(jobLocation: string, selectedCity: string): boolean {
  if (!selectedCity || selectedCity === 'ALL') return true;
  const a = resolveCityOption(jobLocation)?.value ?? jobLocation.trim();
  const b = resolveCityOption(selectedCity)?.value ?? selectedCity.trim();
  return a.toLowerCase() === b.toLowerCase();
}
