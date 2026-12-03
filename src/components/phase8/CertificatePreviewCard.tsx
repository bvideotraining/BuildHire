import { Award, Ban, Download, Printer, ShieldCheck } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { AssessmentCertificateDoc } from '../../lib/assessmentsFirestore';
import { Button } from '../ui/button';
import { Card, CardContent, CardFooter, CardHeader, StatusMarker } from '../ui/card';

interface CertificatePreviewCardProps {
  lang: Lang;
  certificate: AssessmentCertificateDoc;
  isAdmin?: boolean;
  revoking?: boolean;
  onRevoke?: (certificateId: string) => void;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function CertificatePreviewCard({
  lang,
  certificate,
  isAdmin = false,
  revoking = false,
  onRevoke,
}: CertificatePreviewCardProps) {
  const isValid = certificate.status === 'VALID';

  const handleDownloadSvg = () => {
    const cefrLine =
      certificate.cefrLevel !== 'N/A'
        ? `CEFR Level: ${escapeXml(certificate.cefrLevel)} · Score: ${certificate.scorePercent}%`
        : `Assessment Score: ${certificate.scorePercent}% (Passed)`;

    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="850" viewBox="0 0 1200 850">
  <rect width="1200" height="850" fill="#f8fafc"/>
  <rect x="32" y="32" width="1136" height="786" rx="16" fill="#ffffff" stroke="#0f172a" stroke-width="3"/>
  <rect x="48" y="48" width="1104" height="754" rx="10" fill="none" stroke="#cbd5e1" stroke-width="1.5"/>
  <rect x="48" y="48" width="1104" height="10" fill="${isValid ? '#ea580c' : '#dc2626'}"/>
  <text x="96" y="130" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="700" fill="#ea580c" letter-spacing="3">BUILDHIRE · VERIFIED ASSESSMENT CREDENTIAL</text>
  <text x="96" y="210" font-family="Inter, Arial, sans-serif" font-size="44" font-weight="700" fill="#0f172a">Certificate of Competence</text>
  <text x="96" y="270" font-family="Inter, Arial, sans-serif" font-size="20" fill="#475569">This certifies that</text>
  <text x="96" y="340" font-family="Inter, Arial, sans-serif" font-size="48" font-weight="700" fill="#0f172a">${escapeXml(certificate.candidateName)}</text>
  <line x1="96" y1="365" x2="820" y2="365" stroke="#e2e8f0" stroke-width="2"/>
  <text x="96" y="425" font-family="Inter, Arial, sans-serif" font-size="22" fill="#475569">has successfully completed the timed construction &amp; technical assessment for</text>
  <text x="96" y="485" font-family="Inter, Arial, sans-serif" font-size="32" font-weight="700" fill="#1e3a8a">${escapeXml(certificate.trackTitle)}</text>
  <rect x="96" y="535" width="480" height="72" rx="8" fill="#f1f5f9" stroke="#cbd5e1"/>
  <text x="120" y="579" font-family="monospace" font-size="24" font-weight="700" fill="#0f172a">${cefrLine}</text>
  <text x="96" y="685" font-family="monospace" font-size="18" fill="#475569">Certificate ID: ${escapeXml(certificate.id)}</text>
  <text x="96" y="720" font-family="monospace" font-size="18" fill="#475569">Verification Code: ${escapeXml(certificate.verificationCode)}</text>
  <text x="96" y="755" font-family="monospace" font-size="18" fill="#475569">Issued Date: ${escapeXml(certificate.issuedDateLabel)} · Status: ${escapeXml(certificate.status)}</text>
</svg>`;

    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `buildhire-certificate-${certificate.verificationCode.toLowerCase()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card className="overflow-hidden border-slate-300 dark:border-slate-700 print:shadow-none">
      <div className={`h-1.5 w-full ${isValid ? 'bg-primary' : 'bg-destructive'}`} />
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 border-b border-border bg-slate-50/70 pb-4 dark:bg-slate-900/50">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-primary uppercase">
            <Award className="h-4 w-4" aria-hidden="true" />
            <span>
              {lang === 'en'
                ? 'BuildHire Verified Credential'
                : 'شهادة كفاءة موثقة من BuildHire'}
            </span>
          </div>
          <h4 className="font-display text-xl font-bold text-foreground">
            {certificate.candidateName}
          </h4>
          <p className="text-sm font-medium text-muted-foreground">{certificate.trackTitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {certificate.cefrLevel !== 'N/A' && (
            <StatusMarker tone="featured">
              CEFR {certificate.cefrLevel}
            </StatusMarker>
          )}
          <StatusMarker tone={isValid ? 'verified' : 'danger'}>
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isValid
                ? lang === 'en'
                  ? 'VALID'
                  : 'سارية'
                : lang === 'en'
                  ? 'REVOKED'
                  : 'ملغاة'}
            </span>
          </StatusMarker>
        </div>
      </CardHeader>

      <CardContent className="grid gap-4 pt-5 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-secondary/40 p-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            {lang === 'en' ? 'Assessment Score' : 'النتيجة المئوية'}
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-foreground">
            {certificate.scorePercent}%
          </p>
        </div>

        <div className="rounded-lg border border-border bg-secondary/40 p-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            {lang === 'en' ? 'Verification Code' : 'رمز التحقق'}
          </p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
            {certificate.verificationCode}
          </p>
          <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
            {certificate.id}
          </p>
        </div>

        <div className="rounded-lg border border-border bg-secondary/40 p-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            {lang === 'en' ? 'Issue Date' : 'تاريخ الإصدار'}
          </p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
            {certificate.issuedDateLabel}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {certificate.track}
          </p>
        </div>
      </CardContent>

      <CardFooter className="flex-wrap gap-2 bg-card print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleDownloadSvg}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Download SVG' : 'تحميل الشهادة SVG'}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Print / PDF' : 'طباعة / PDF'}</span>
          </Button>
        </div>

        {isAdmin && isValid && onRevoke && (
          <Button
            size="sm"
            variant="outline"
            disabled={revoking}
            onClick={() => onRevoke(certificate.id)}
            className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
          >
            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{lang === 'en' ? 'Revoke Certificate' : 'إلغاء الشهادة'}</span>
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
