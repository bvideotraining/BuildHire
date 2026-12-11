export type SecretCategory = 'EMAIL' | 'AI' | 'OAUTH' | 'CUSTOM';

export type SecretConfigSource = 'admin_override' | 'environment' | 'unset';

export interface BuiltInSecretDef {
  key: string;
  category: Exclude<SecretCategory, 'CUSTOM'>;
  isSensitive: boolean;
  labelEn: string;
  labelAr: string;
  descriptionEn: string;
  descriptionAr: string;
  placeholder: string;
}

export interface AdminSecretSummary {
  key: string;
  labelEn: string;
  labelAr: string;
  descriptionEn: string;
  descriptionAr: string;
  category: SecretCategory;
  isCustom: boolean;
  isSensitive: boolean;
  configured: boolean;
  source: SecretConfigSource;
  hasBootDefault: boolean;
  previewValue: string;
  placeholder: string;
  updatedByUid?: string;
  updatedByName?: string;
  updatedAtIso?: string;
}

export const BUILT_IN_ADMIN_SECRETS: ReadonlyArray<BuiltInSecretDef> = [
  {
    key: 'EMAIL_FROM',
    category: 'EMAIL',
    isSensitive: false,
    labelEn: 'Sender From Address',
    labelAr: 'عنوان بريد المُرسل',
    descriptionEn: 'Verified sender address shown on candidate invites and alert digests.',
    descriptionAr: 'عنوان البريد المرسل الظاهر في دعوات المرشحين وتنبيهات الوظائف.',
    placeholder: 'recruitment@yourdomain.com',
  },
  {
    key: 'RESEND_API_KEY',
    category: 'EMAIL',
    isSensitive: true,
    labelEn: 'Resend API Key',
    labelAr: 'مفتاح Resend API',
    descriptionEn: 'HTTP email transport API key for Resend delivery.',
    descriptionAr: 'مفتاح واجهة Resend لإرسال رسائل البريد الإلكتروني.',
    placeholder: 're_xxxxxxxxxxxxxxxxxxxxxxxxx',
  },
  {
    key: 'SMTP_HOST',
    category: 'EMAIL',
    isSensitive: false,
    labelEn: 'SMTP Host',
    labelAr: 'خادم SMTP',
    descriptionEn: 'Hostname of your outbound SMTP mail server.',
    descriptionAr: 'اسم مضيف خادم البريد الصادر SMTP.',
    placeholder: 'smtp.gmail.com',
  },
  {
    key: 'SMTP_PORT',
    category: 'EMAIL',
    isSensitive: false,
    labelEn: 'SMTP Port',
    labelAr: 'منفذ SMTP',
    descriptionEn: 'TCP port for SMTP (usually 587 STARTTLS or 465 SSL/TLS).',
    descriptionAr: 'رقم المنفذ لخادم SMTP (غالباً 587 أو 465).',
    placeholder: '587',
  },
  {
    key: 'SMTP_USER',
    category: 'EMAIL',
    isSensitive: true,
    labelEn: 'SMTP Username',
    labelAr: 'اسم مستخدم SMTP',
    descriptionEn: 'Authentication username or email for your SMTP relay.',
    descriptionAr: 'اسم المستخدم أو البريد لمصادقة خادم SMTP.',
    placeholder: 'notifications@yourdomain.com',
  },
  {
    key: 'SMTP_PASS',
    category: 'EMAIL',
    isSensitive: true,
    labelEn: 'SMTP Password / App Key',
    labelAr: 'كلمة مرور SMTP',
    descriptionEn: 'SMTP password or app-specific password stored strictly on the server.',
    descriptionAr: 'كلمة مرور SMTP أو رمز التطبيق (يُحفظ على الخادم فقط).',
    placeholder: '••••••••••••••••',
  },
  {
    key: 'EMAIL_WEBHOOK_URL',
    category: 'EMAIL',
    isSensitive: true,
    labelEn: 'Email Webhook URL (Optional Fallback)',
    labelAr: 'رابط Webhook للبريد (بديل اختياري)',
    descriptionEn:
      'Optional fallback (only used if RESEND_API_KEY and SMTP_* are unset): external HTTPS endpoint (n8n, Make, Zapier, or Apps Script) that accepts POST JSON email payloads.',
    descriptionAr:
      'بديل اختياري (يُستخدم فقط عند عدم ضبط RESEND_API_KEY أو SMTP_*): رابط HTTPS خارجي في n8n أو Make أو Zapier لاستقبال بيانات البريد.',
    placeholder: 'https://hook.eu2.make.com/your-webhook-id',
  },
  {
    key: 'LINKEDIN_CLIENT_SECRET',
    category: 'OAUTH',
    isSensitive: true,
    labelEn: 'LinkedIn Client Secret',
    labelAr: 'المفتاح السري لـ LinkedIn',
    descriptionEn: 'Server-side Primary Client Secret for LinkedIn OpenID Connect token exchange.',
    descriptionAr: 'المفتاح السري لتبادل رموز تسجيل الدخول عبر LinkedIn.',
    placeholder: 'WPL_AP1.xxxxxxxxxxxxxxxx',
  },
  {
    key: 'GEMINI_API_KEY',
    category: 'AI',
    isSensitive: true,
    labelEn: 'Gemini API Key',
    labelAr: 'مفتاح Gemini API',
    descriptionEn: 'Server-side Google Gemini API key for CV parsing, ATS scoring, and AI ranking.',
    descriptionAr: 'مفتاح Gemini على الخادم لتحليل السير الذاتية وتقييم ATS وترتيب المرشحين.',
    placeholder: 'AIzaSyxxxxxxxxxxxxxxxxxxxxxx',
  },
  {
    key: 'ANTHROPIC_API_KEY',
    category: 'AI',
    isSensitive: true,
    labelEn: 'Anthropic Claude API Key',
    labelAr: 'مفتاح Anthropic Claude',
    descriptionEn: 'Server-side Claude API key for Live Excel and Resume Bank extraction.',
    descriptionAr: 'مفتاح Claude على الخادم لاستخراج بيانات السير الذاتية إلى جداول Excel.',
    placeholder: 'sk-ant-api03-xxxxxxxxxxxxxxxx',
  },
  {
    key: 'ANTHROPIC_MODEL',
    category: 'AI',
    isSensitive: false,
    labelEn: 'Anthropic Model Override',
    labelAr: 'نموذج Anthropic النشط',
    descriptionEn: 'Claude model identifier or alias (e.g. claude-sonnet-4-20250514, Sonnet).',
    descriptionAr: 'اسم أو اختصار نموذج Claude المستخدم على الخادم.',
    placeholder: 'claude-sonnet-4-20250514',
  },
];

export const BUILT_IN_SECRET_MAP = new Map<string, BuiltInSecretDef>(
  BUILT_IN_ADMIN_SECRETS.map((item) => [item.key, item])
);

export const FUTURE_SECRET_SUGGESTIONS: ReadonlyArray<{
  key: string;
  category: SecretCategory;
  isSensitive: boolean;
  description: string;
}> = [
  {
    key: 'LINKEDIN_CLIENT_ID',
    category: 'OAUTH',
    isSensitive: false,
    description: 'LinkedIn OAuth Client ID paired with LINKEDIN_CLIENT_SECRET.',
  },
  {
    key: 'SMTP_SECURE',
    category: 'EMAIL',
    isSensitive: false,
    description: 'Set to "true" for implicit TLS on port 465 or "false" for STARTTLS on 587.',
  },
  {
    key: 'STRIPE_SECRET_KEY',
    category: 'CUSTOM',
    isSensitive: true,
    description: 'Server-side Stripe secret key for future billing or featured job payments.',
  },
  {
    key: 'WEBHOOK_SIGNING_SECRET',
    category: 'CUSTOM',
    isSensitive: true,
    description: 'HMAC signing secret for verifying outbound/inbound integration webhooks.',
  },
];

export const RESERVED_SYSTEM_ENV_KEYS = new Set<string>([
  'PATH',
  'NODE_OPTIONS',
  'NODE_ENV',
  'PORT',
  'HOME',
  'SHELL',
  'USER',
  'PWD',
  'TERM',
  'TMPDIR',
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'DYLD_LIBRARY_PATH',
  'SSL_CERT_FILE',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'ALL_PROXY',
  'NO_PROXY',
  'BUILDHIRE_NO_LISTEN',
  'APP_URL',
  'K_SERVICE',
  'K_REVISION',
  'GOOGLE_APPLICATION_CREDENTIALS',
  '__PROTO__',
  'CONSTRUCTOR',
  'PROTOTYPE',
]);

const PLACEHOLDER_ENV_VALUES = new Set<string>([
  'MY_GEMINI_API_KEY',
  'MY_ANTHROPIC_API_KEY',
  'MY_LINKEDIN_CLIENT_SECRET',
  'MY_LINKEDIN_CLIENT_ID',
  'MY_APP_URL',
]);

export function validateSecretKeyName(rawKey: string): {
  valid: boolean;
  normalizedKey: string;
  error?: string;
} {
  const normalizedKey = String(rawKey || '')
    .trim()
    .toUpperCase();

  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(normalizedKey)) {
    return {
      valid: false,
      normalizedKey,
      error:
        'Secret key must be 2-64 characters using uppercase letters, digits, and underscores (starting with A-Z).',
    };
  }

  if (normalizedKey.startsWith('VITE_') || normalizedKey.startsWith('NEXT_PUBLIC_')) {
    return {
      valid: false,
      normalizedKey,
      error: 'Client-exposed prefixes (VITE_ / NEXT_PUBLIC_) are not allowed in server secrets.',
    };
  }

  if (RESERVED_SYSTEM_ENV_KEYS.has(normalizedKey)) {
    return {
      valid: false,
      normalizedKey,
      error: `The runtime variable "${normalizedKey}" is protected and cannot be modified.`,
    };
  }

  return { valid: true, normalizedKey };
}

export function isAllowedPublicWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    const octets = host.split('.');
    if (octets.length === 4 && octets[0] === '172') {
      const second = Number(octets[1]);
      if (second >= 16 && second <= 31) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isConfiguredEnvValue(key: string, rawValue: string | undefined): boolean {
  const trimmed = (rawValue || '').trim();
  if (!trimmed) return false;
  if (PLACEHOLDER_ENV_VALUES.has(trimmed)) return false;
  if (key === 'EMAIL_WEBHOOK_URL' && !isAllowedPublicWebhookUrl(trimmed)) return false;
  return true;
}

export function validateSecretValue(
  key: string,
  rawValue: string
): { valid: boolean; cleanValue: string; error?: string } {
  if (typeof rawValue !== 'string') {
    return { valid: false, cleanValue: '', error: 'Secret value must be a string.' };
  }
  const cleanValue = rawValue.trim();
  if (!cleanValue) {
    return { valid: false, cleanValue: '', error: 'Secret value cannot be empty. Use Clear/Delete to remove.' };
  }
  if (cleanValue.length > 4096) {
    return { valid: false, cleanValue: '', error: 'Secret value exceeds 4096 characters.' };
  }
  // Block NUL and control characters (including CR/LF header injection)
  if (/[\x00-\x1f\x7f]/.test(cleanValue)) {
    return {
      valid: false,
      cleanValue: '',
      error: 'Secret value contains invalid control or newline characters.',
    };
  }
  if (PLACEHOLDER_ENV_VALUES.has(cleanValue)) {
    return {
      valid: false,
      cleanValue: '',
      error: 'Please enter an actual credential instead of a placeholder.',
    };
  }

  if (key === 'SMTP_PORT') {
    if (!/^\d{1,5}$/.test(cleanValue)) {
      return { valid: false, cleanValue: '', error: 'SMTP_PORT must be a numeric port between 1 and 65535.' };
    }
    const port = Number(cleanValue);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { valid: false, cleanValue: '', error: 'SMTP_PORT must be between 1 and 65535.' };
    }
  }

  if (key === 'EMAIL_WEBHOOK_URL' && !isAllowedPublicWebhookUrl(cleanValue)) {
    return {
      valid: false,
      cleanValue: '',
      error: 'EMAIL_WEBHOOK_URL must be a public http(s) URL (private/localhost addresses are blocked).',
    };
  }

  if (key === 'EMAIL_FROM') {
    const emailMatch = cleanValue.match(/<([^<>]+)>/);
    const addr = (emailMatch ? emailMatch[1] : cleanValue).trim();
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(addr) || addr.length > 254) {
      return {
        valid: false,
        cleanValue: '',
        error: 'EMAIL_FROM must be a valid email address or "Name <email@domain.com>".',
      };
    }
  }

  if (key === 'SMTP_HOST' && !/^[a-zA-Z0-9.-]{2,253}$/.test(cleanValue)) {
    return {
      valid: false,
      cleanValue: '',
      error: 'SMTP_HOST must be a valid hostname (e.g. smtp.gmail.com).',
    };
  }

  if (key === 'ANTHROPIC_MODEL' && !/^[a-zA-Z0-9._:-]{2,100}$/.test(cleanValue)) {
    return {
      valid: false,
      cleanValue: '',
      error: 'ANTHROPIC_MODEL must be a valid model identifier (e.g. claude-sonnet-4-20250514).',
    };
  }

  return { valid: true, cleanValue };
}

export function maskSecretValue(rawValue: string | undefined, isSensitive: boolean): string {
  const trimmed = (rawValue || '').trim();
  if (!trimmed || PLACEHOLDER_ENV_VALUES.has(trimmed)) return '';
  if (!isSensitive) return trimmed;
  if (trimmed.length <= 4) return '••••';
  if (trimmed.length <= 8) return `••••${trimmed.slice(-2)}`;
  return `${trimmed.slice(0, 2)}••••••••${trimmed.slice(-4)}`;
}

export function normalizeSecretCategory(raw: unknown, fallbackKey?: string): SecretCategory {
  if (raw === 'EMAIL' || raw === 'AI' || raw === 'OAUTH' || raw === 'CUSTOM') {
    return raw;
  }
  const def = fallbackKey ? BUILT_IN_SECRET_MAP.get(fallbackKey) : undefined;
  return def?.category ?? 'CUSTOM';
}
