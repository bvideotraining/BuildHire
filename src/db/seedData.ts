export interface SeedCategory {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  specialization:
    | 'FIELD_TRADES'
    | 'SITE_ENGINEERING'
    | 'BIM_PLANNING'
    | 'SAFETY_HSE'
    | 'ADMIN_ASSISTANT'
    | 'HUMAN_RESOURCES'
    | 'ACCOUNTING_FINANCE'
    | 'PROCUREMENT'
    | 'OFFICE_SUPPORT';
}

export interface SeedSkill {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  domain: string;
}

export interface SeedCertification {
  id: string;
  slug: string;
  code: string;
  nameEn: string;
  nameAr: string;
  issuingBody: string;
  requiresExpiry: boolean;
}

export interface SeedJob {
  id: string;
  slug: string;
  companyName: string;
  categorySlug: string;
  title: string;
  siteLocation: string;
  country: string;
  employmentType: 'FULL_TIME' | 'CONTRACT' | 'DAY_RATE' | 'SEASONAL';
  experienceLevel: 'ENTRY' | 'MID' | 'SENIOR' | 'LEAD';
  salaryMin: number;
  salaryMax: number;
  salaryCurrency: string;
  accommodationProvided: boolean;
  transportProvided: boolean;
  requiredCerts: string[];
  isUrgent: boolean;
  status: 'PUBLISHED';
}

export interface SeedTestTrack {
  id: string;
  slug: string;
  track:
    | 'ENGLISH_CEFR'
    | 'COGNITIVE_APTITUDE'
    | 'MICROSOFT_EXCEL'
    | 'AUTOCAD'
    | 'REVIT'
    | 'PRIMAVERA_P6';
  titleEn: string;
  titleAr: string;
  durationMinutes: number;
  questionCount: number;
  sampleQuestion: string;
}

export const SEED_CATEGORIES: SeedCategory[] = [
  { id: 'cat-civil', slug: 'site-civil-engineering', nameEn: 'Site & Civil Engineering', nameAr: 'الهندسة المدنية والمواقع', specialization: 'SITE_ENGINEERING' },
  { id: 'cat-mep', slug: 'mep-trades', nameEn: 'MEP & Skilled Trades', nameAr: 'أعمال الكهرباء والميكانيكا والسباكة', specialization: 'FIELD_TRADES' },
  { id: 'cat-crane', slug: 'heavy-equipment-cranes', nameEn: 'Crane & Heavy Equipment', nameAr: 'الرافعات والمعدات الثقيلة', specialization: 'FIELD_TRADES' },
  { id: 'cat-hse', slug: 'hse-safety', nameEn: 'Health, Safety & Environment (HSE)', nameAr: 'السلامة والصحة المهنية', specialization: 'SAFETY_HSE' },
  { id: 'cat-bim', slug: 'bim-planning-qs', nameEn: 'BIM, AutoCAD, Primavera & QS', nameAr: 'نمذجة المعلومات والتخطيط وحصر الكميات', specialization: 'BIM_PLANNING' },
  { id: 'cat-admin', slug: 'administrative-office-assistant', nameEn: 'Administrative Office Assistant', nameAr: 'مساعد إداري ومكتبي', specialization: 'ADMIN_ASSISTANT' },
  { id: 'cat-hr', slug: 'human-resources-workers', nameEn: 'Human Resources (HR) Workers', nameAr: 'موظفو الموارد البشرية', specialization: 'HUMAN_RESOURCES' },
  { id: 'cat-finance', slug: 'accounting-finance-workers', nameEn: 'Accounting & Finance Workers', nameAr: 'موظفو المحاسبة والمالية', specialization: 'ACCOUNTING_FINANCE' },
  { id: 'cat-procurement', slug: 'procurement-workers', nameEn: 'Procurement & Supply Workers', nameAr: 'موظفو المشتريات والتوريد', specialization: 'PROCUREMENT' },
  { id: 'cat-office-boy', slug: 'office-boy-support', nameEn: 'Office Boy / Office Support Workers', nameAr: 'خدمات مكتبية وضيافة (أوفيس بوي)', specialization: 'OFFICE_SUPPORT' },
];

export const SEED_SKILLS: SeedSkill[] = [
  { id: 'sk-autocad', slug: 'autocad', nameEn: 'AutoCAD 2D/3D', nameAr: 'أوتوكاد ثنائي وثلاثي الأبعاد', domain: 'software' },
  { id: 'sk-revit', slug: 'revit-bim', nameEn: 'Autodesk Revit BIM', nameAr: 'ريفيت BIM', domain: 'software' },
  { id: 'sk-p6', slug: 'primavera-p6', nameEn: 'Oracle Primavera P6', nameAr: 'بريمافيرا P6', domain: 'software' },
  { id: 'sk-excel', slug: 'microsoft-excel', nameEn: 'Microsoft Excel (Financial & BOQ)', nameAr: 'إكسل المتقدم للجداول المالية والكميات', domain: 'software' },
  { id: 'sk-payroll', slug: 'site-hr-payroll', nameEn: 'Site Payroll & Labor Mobilization', nameAr: 'الرواتب وتعبئة العمالة', domain: 'hr' },
  { id: 'sk-ap-ar', slug: 'project-accounting', nameEn: 'Subcontractor IPC & Accounts Payable', nameAr: 'مستخلصات المقاولين والذمم الدائنة', domain: 'finance' },
  { id: 'sk-rfq', slug: 'procurement-rfq', nameEn: 'RFQ, Vendor Evaluation & Purchase Orders', nameAr: 'طلبات عروض الأسعار وأوامر الشراء', domain: 'procurement' },
  { id: 'sk-doc-ctrl', slug: 'office-document-control', nameEn: 'Office Administration & Document Control', nameAr: 'الإدارة المكتبية وضبط المستندات', domain: 'admin' },
  { id: 'sk-hospitality', slug: 'office-logistics-support', nameEn: 'Office Support, Courier & Hospitality', nameAr: 'الدعم المكتبي والمراسلات والضيافة', domain: 'office_support' },
  { id: 'sk-welding', slug: 'structural-welding', nameEn: '6G Structural & Pipe Welding', nameAr: 'لحام هيكلي وأنابيب 6G', domain: 'trades' },
];

export const SEED_CERTIFICATIONS: SeedCertification[] = [
  { id: 'cert-osha30', slug: 'osha-30', code: 'OSHA 30', nameEn: 'OSHA 30-Hour Construction Safety', nameAr: 'شهادة السلامة الإنشائية OSHA 30', issuingBody: 'OSHA', requiresExpiry: true },
  { id: 'cert-nebosh', slug: 'nebosh-igc', code: 'NEBOSH IGC', nameEn: 'NEBOSH International General Certificate', nameAr: 'شهادة نيبوش الدولية للسلامة', issuingBody: 'NEBOSH', requiresExpiry: false },
  { id: 'cert-cscs', slug: 'cscs-card', code: 'CSCS', nameEn: 'Construction Skills Certification Scheme', nameAr: 'بطاقة مهارات البناء CSCS', issuingBody: 'CSCS UK', requiresExpiry: true },
  { id: 'cert-pmp', slug: 'pmp', code: 'PMP', nameEn: 'Project Management Professional', nameAr: 'شهادة إدارة المشاريع الاحترافية PMP', issuingBody: 'PMI', requiresExpiry: true },
  { id: 'cert-crane', slug: 'nccco-crane', code: 'NCCCO', nameEn: 'Tower & Mobile Crane Operator License', nameAr: 'رخصة تشغيل الرافعات البرجية والمتحركة', issuingBody: 'NCCCO / Accredited', requiresExpiry: true },
  { id: 'cert-cips', slug: 'cips-l4', code: 'CIPS L4', nameEn: 'CIPS Diploma in Procurement & Supply', nameAr: 'دبلوم المشتريات والتوريد CIPS', issuingBody: 'CIPS', requiresExpiry: false },
  { id: 'cert-cma', slug: 'cma-acca', code: 'CMA / ACCA', nameEn: 'Certified Management / Chartered Accountant', nameAr: 'محاسب إداري أو قانوني معتمد', issuingBody: 'IMA / ACCA', requiresExpiry: false },
  { id: 'cert-shrm', slug: 'shrm-cp', code: 'SHRM-CP', nameEn: 'SHRM Certified HR Professional', nameAr: 'أخصائي موارد بشرية معتمد SHRM', issuingBody: 'SHRM', requiresExpiry: true },
];

export const SEED_JOBS: SeedJob[] = [
  { id: 'job-01', slug: 'senior-site-civil-engineer-new-capital', companyName: 'Al-Bina Civil Contracting', categorySlug: 'site-civil-engineering', title: 'Senior Site Civil Engineer', siteLocation: 'New Administrative Capital', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'SENIOR', salaryMin: 36000, salaryMax: 52000, salaryCurrency: 'L.E.', accommodationProvided: true, transportProvided: true, requiredCerts: ['pmp', 'osha-30'], isUrgent: true, status: 'PUBLISHED' },
  { id: 'job-02', slug: 'mep-site-supervisor-new-cairo', companyName: 'Meridian MEP Systems', categorySlug: 'mep-trades', title: 'MEP Site Supervisor (HVAC & Chilled Water)', siteLocation: 'New Cairo', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'SENIOR', salaryMin: 30000, salaryMax: 44000, salaryCurrency: 'L.E.', accommodationProvided: true, transportProvided: true, requiredCerts: ['osha-30'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-03', slug: 'tower-crane-operator-new-cairo', companyName: 'Nile Delta Infrastructure', categorySlug: 'heavy-equipment-cranes', title: 'Certified Tower Crane Operator', siteLocation: 'New Cairo', country: 'EG', employmentType: 'CONTRACT', experienceLevel: 'MID', salaryMin: 20000, salaryMax: 29000, salaryCurrency: 'L.E.', accommodationProvided: true, transportProvided: true, requiredCerts: ['nccco-crane', 'osha-30'], isUrgent: true, status: 'PUBLISHED' },
  { id: 'job-04', slug: 'hse-safety-officer-ain-sokhna', companyName: 'Apex Industrial Builders', categorySlug: 'hse-safety', title: 'Site HSE Safety Officer', siteLocation: 'Ain Sokhna', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'MID', salaryMin: 22000, salaryMax: 32000, salaryCurrency: 'L.E.', accommodationProvided: true, transportProvided: true, requiredCerts: ['nebosh-igc', 'osha-30'], isUrgent: true, status: 'PUBLISHED' },
  { id: 'job-05', slug: 'bim-revit-coordinator-sheikh-zayed', companyName: 'Horizon Engineering Consultancy', categorySlug: 'bim-planning-qs', title: 'Revit BIM Coordinator (Structural & MEP)', siteLocation: 'Sheikh Zayed', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'SENIOR', salaryMin: 34000, salaryMax: 48000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: false, requiredCerts: ['pmp'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-06', slug: 'primavera-p6-planning-engineer-new-alamein', companyName: 'Al-Bina Civil Contracting', categorySlug: 'bim-planning-qs', title: 'Primavera P6 Planning & Scheduling Engineer', siteLocation: 'New Alamein', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'SENIOR', salaryMin: 35000, salaryMax: 50000, salaryCurrency: 'L.E.', accommodationProvided: true, transportProvided: true, requiredCerts: ['pmp'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-07', slug: 'administrative-office-assistant-cairo', companyName: 'Horizon Engineering Consultancy', categorySlug: 'administrative-office-assistant', title: 'Administrative Office Assistant — Site & HQ Operations', siteLocation: 'Cairo', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'ENTRY', salaryMin: 9000, salaryMax: 13500, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: true, requiredCerts: [], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-08', slug: 'hr-mobilization-coordinator-10th-ramadan', companyName: 'Apex Industrial Builders', categorySlug: 'human-resources-workers', title: 'Human Resources (HR) & Crew Mobilization Specialist', siteLocation: '10th of Ramadan', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'MID', salaryMin: 18000, salaryMax: 26000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: true, requiredCerts: ['shrm-cp'], isUrgent: true, status: 'PUBLISHED' },
  { id: 'job-09', slug: 'construction-project-accountant-alexandria', companyName: 'Nile Delta Infrastructure', categorySlug: 'accounting-finance-workers', title: 'Construction Project Accountant (IPC & Payables)', siteLocation: 'Alexandria', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'MID', salaryMin: 17000, salaryMax: 25000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: true, requiredCerts: ['cma-acca'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-10', slug: 'senior-procurement-officer-civil-cairo', companyName: 'Al-Bina Civil Contracting', categorySlug: 'procurement-workers', title: 'Construction Procurement & Subcontract Officer', siteLocation: 'Cairo', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'SENIOR', salaryMin: 26000, salaryMax: 38000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: true, requiredCerts: ['cips-l4'], isUrgent: true, status: 'PUBLISHED' },
  { id: 'job-11', slug: 'office-boy-site-office-support-new-cairo', companyName: 'Nile Delta Infrastructure', categorySlug: 'office-boy-support', title: 'Office Boy & Site Office Support Worker', siteLocation: 'New Cairo', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'ENTRY', salaryMin: 6500, salaryMax: 9000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: true, requiredCerts: [], isUrgent: true, status: 'PUBLISHED' },
  { id: 'job-12', slug: 'industrial-electrician-high-voltage-suez', companyName: 'Meridian MEP Systems', categorySlug: 'mep-trades', title: 'Licensed Industrial Electrician (HV/LV)', siteLocation: 'Suez', country: 'EG', employmentType: 'CONTRACT', experienceLevel: 'MID', salaryMin: 16000, salaryMax: 24000, salaryCurrency: 'L.E.', accommodationProvided: true, transportProvided: true, requiredCerts: ['osha-30', 'cscs-card'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-13', slug: 'structural-pipe-welder-6g-port-said', companyName: 'Apex Industrial Builders', categorySlug: 'mep-trades', title: '6G Certified Structural & Pipe Welder', siteLocation: 'Port Said', country: 'EG', employmentType: 'DAY_RATE', experienceLevel: 'MID', salaryMin: 19000, salaryMax: 28000, salaryCurrency: 'L.E.', accommodationProvided: true, transportProvided: true, requiredCerts: ['osha-30'], isUrgent: true, status: 'PUBLISHED' },
  { id: 'job-14', slug: 'autocad-shop-drawing-drafter-giza', companyName: 'Horizon Engineering Consultancy', categorySlug: 'bim-planning-qs', title: 'AutoCAD Shop Drawing Drafter', siteLocation: 'Giza', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'MID', salaryMin: 15000, salaryMax: 22000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: false, requiredCerts: [], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-15', slug: 'quantity-surveyor-estimator-new-capital', companyName: 'Al-Bina Civil Contracting', categorySlug: 'bim-planning-qs', title: 'Quantity Surveyor & Tender Estimator', siteLocation: 'New Administrative Capital', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'SENIOR', salaryMin: 32000, salaryMax: 45000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: true, requiredCerts: ['pmp'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-16', slug: 'site-foreman-concrete-works-october', companyName: 'Nile Delta Infrastructure', categorySlug: 'site-civil-engineering', title: 'General Foreman — Concrete & Formwork', siteLocation: '6th of October', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'SENIOR', salaryMin: 22000, salaryMax: 31000, salaryCurrency: 'L.E.', accommodationProvided: true, transportProvided: true, requiredCerts: ['osha-30'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-17', slug: 'finance-payroll-officer-ismailia', companyName: 'Meridian MEP Systems', categorySlug: 'accounting-finance-workers', title: 'Finance & Site Payroll Accountant', siteLocation: 'Ismailia', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'MID', salaryMin: 16000, salaryMax: 23000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: false, requiredCerts: ['cma-acca'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-18', slug: 'hr-recruitment-specialist-trades-cairo', companyName: 'Al-Bina Civil Contracting', categorySlug: 'human-resources-workers', title: 'HR Technical Recruiter (Trades & Engineering)', siteLocation: 'Cairo', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'MID', salaryMin: 15000, salaryMax: 22000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: true, requiredCerts: ['shrm-cp'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-19', slug: 'materials-buyer-procurement-mansoura', companyName: 'Apex Industrial Builders', categorySlug: 'procurement-workers', title: 'MEP & Steel Materials Buyer (Procurement)', siteLocation: 'Mansoura', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'MID', salaryMin: 18000, salaryMax: 27000, salaryCurrency: 'L.E.', accommodationProvided: true, transportProvided: true, requiredCerts: ['cips-l4'], isUrgent: false, status: 'PUBLISHED' },
  { id: 'job-20', slug: 'executive-admin-assistant-pmo-hurghada', companyName: 'Horizon Engineering Consultancy', categorySlug: 'administrative-office-assistant', title: 'PMO Administrative Office Assistant', siteLocation: 'Hurghada', country: 'EG', employmentType: 'FULL_TIME', experienceLevel: 'MID', salaryMin: 14000, salaryMax: 20000, salaryCurrency: 'L.E.', accommodationProvided: false, transportProvided: true, requiredCerts: [], isUrgent: false, status: 'PUBLISHED' },
];

export const SEED_TESTS: SeedTestTrack[] = [
  {
    id: 'test-english',
    slug: 'english-cefr-construction',
    track: 'ENGLISH_CEFR',
    titleEn: 'English Proficiency (CEFR A1–C2)',
    titleAr: 'اختبار الكفاءة في اللغة الإنجليزية (CEFR)',
    durationMinutes: 30,
    questionCount: 35,
    sampleQuestion: 'Select the correct safety notice phrasing for an active excavation zone.',
  },
  {
    id: 'test-cognitive',
    slug: 'cognitive-aptitude',
    track: 'COGNITIVE_APTITUDE',
    titleEn: 'Cognitive, Numerical & Spatial Aptitude',
    titleAr: 'اختبار القدرات الذهنية والعددية والمكانية',
    durationMinutes: 25,
    questionCount: 30,
    sampleQuestion: 'Identify the rotated 3D isometric steel bracket matching blueprint view A.',
  },
  {
    id: 'test-excel',
    slug: 'microsoft-excel-boq-finance',
    track: 'MICROSOFT_EXCEL',
    titleEn: 'Microsoft Excel (BOQ, Finance & Procurement)',
    titleAr: 'اختبار مايكروسوفت إكسل (الكميات والمالية والمشتريات)',
    durationMinutes: 25,
    questionCount: 30,
    sampleQuestion: 'Which INDEX/MATCH or XLOOKUP formula dynamically pulls vendor unit rates by material code?',
  },
  {
    id: 'test-autocad',
    slug: 'autocad-drafting',
    track: 'AUTOCAD',
    titleEn: 'Autodesk AutoCAD 2D/3D Drafting',
    titleAr: 'اختبار أوتوكاد للرسم الهندسي',
    durationMinutes: 25,
    questionCount: 30,
    sampleQuestion: 'Which XREF attachment mode prevents circular reference loops across architectural and MEP sheets?',
  },
  {
    id: 'test-revit',
    slug: 'revit-bim-coordination',
    track: 'REVIT',
    titleEn: 'Autodesk Revit BIM Coordination',
    titleAr: 'اختبار ريفيت ونمذجة معلومات البناء BIM',
    durationMinutes: 30,
    questionCount: 30,
    sampleQuestion: 'How do Shared Coordinates align structural and MEP Revit models on a multi-tower site?',
  },
  {
    id: 'test-primavera',
    slug: 'primavera-p6-scheduling',
    track: 'PRIMAVERA_P6',
    titleEn: 'Oracle Primavera P6 Scheduling',
    titleAr: 'اختبار بريمافيرا P6 لتخطيط المشاريع',
    durationMinutes: 30,
    questionCount: 30,
    sampleQuestion: 'What happens to Total Float when a successor activity lag increases on a non-critical path?',
  },
];
