import { useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Clock,
  Flame,
  Plus,
  Search,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import { Lang } from '../../data/productPlan';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import {
  Dialog,
  EmptyState,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  ToastItem,
} from '../ui/feedback-data';
import { Checkbox, Input, Label, Select, Switch, Textarea } from '../ui/form-controls';

interface ComponentsShowcaseProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function ComponentsShowcase({ lang, onPushToast }: ComponentsShowcaseProps) {
  const [roleTitle, setRoleTitle] = useState('');
  const [hasError, setHasError] = useState(false);
  const [track, setTrack] = useState('engineering');
  const [accommodation, setAccommodation] = useState(true);
  const [publicProfile, setPublicProfile] = useState(true);
  const [loadingTable, setLoadingTable] = useState(false);
  const [showEmpty, setShowEmpty] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);

  const sampleCandidates = [
    {
      name: lang === 'en' ? 'Tariq Al-Mansour' : 'طارق المنصور',
      role: lang === 'en' ? 'Site Civil Engineer' : 'مهندس مدني مواقع',
      cert: 'PMP · OSHA 30',
      score: '94%',
      status: 'verified' as const,
      statusLabel: lang === 'en' ? 'Verified' : 'موثق',
    },
    {
      name: lang === 'en' ? 'Nadia El-Sayed' : 'نادية السيد',
      role: lang === 'en' ? 'Accounting & Finance Lead' : 'مسؤولة محاسبة ومالية',
      cert: 'CMA · Excel 96%',
      score: '91%',
      status: 'featured' as const,
      statusLabel: lang === 'en' ? 'Featured' : 'مميز',
    },
    {
      name: lang === 'en' ? 'Karim Hassan' : 'كريم حسن',
      role: lang === 'en' ? 'Procurement Specialist' : 'أخصائي مشتريات',
      cert: 'CIPS L4 · Arabic/EN',
      score: '88%',
      status: 'urgent' as const,
      statusLabel: lang === 'en' ? 'Immediate' : 'متاح فوراً',
    },
  ];

  return (
    <section id="components" className="scroll-mt-24 space-y-8">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-primary">
          {lang === 'en' ? '02. Component Library (shadcn/ui Style)' : '02. مكتبة المكونات التفاعلية'}
        </p>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground">
          {lang === 'en'
            ? 'Buttons, Form Controls, Tables, Modals & Feedback States'
            : 'الأزرار والنماذج والجداول والنوافذ وحالات التحميل'}
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {lang === 'en'
            ? 'Built with CVA variants, strict focus-visible rings, tabular figures, and zero-pill metadata rules.'
            : 'مصممة بمتغيرات CVA وإطارات تركيز واضحة وأرقام جدولية متناسقة.'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Button & StatusMarker Variants */}
        <Card>
          <CardHeader>
            <CardTitle>
              {lang === 'en' ? 'Button Variants, Sizes & Status Markers' : 'أنواع الأزرار وشارات الحالة'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="default">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{lang === 'en' ? 'Post Job' : 'نشر وظيفة'}</span>
              </Button>
              <Button variant="steel">
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{lang === 'en' ? 'Apply Now' : 'تقديم الآن'}</span>
              </Button>
              <Button variant="secondary">
                {lang === 'en' ? 'Save Draft' : 'حفظ كمسودة'}
              </Button>
              <Button variant="outline">
                {lang === 'en' ? 'Preview' : 'معاينة'}
              </Button>
              <Button variant="ghost">
                {lang === 'en' ? 'Cancel' : 'إلغاء'}
              </Button>
              <Button variant="destructive" size="sm">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Archive' : 'أرشفة'}</span>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
              <Button size="sm" variant="outline">
                {lang === 'en' ? 'Small (36px)' : 'صغير'}
              </Button>
              <Button size="default" variant="outline">
                {lang === 'en' ? 'Default (40px)' : 'قياسي'}
              </Button>
              <Button size="lg" variant="default">
                {lang === 'en' ? 'Large CTA (44px)' : 'كبير'}
              </Button>
              <Button size="icon" variant="outline" aria-label="Search">
                <Search className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button disabled variant="default">
                {lang === 'en' ? 'Disabled' : 'معطل'}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <StatusMarker tone="verified">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Verified' : 'موثق'}</span>
              </StatusMarker>
              <StatusMarker tone="urgent">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Urgent' : 'عاجل'}</span>
              </StatusMarker>
              <StatusMarker tone="featured">
                <Star className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Featured' : 'مميز'}</span>
              </StatusMarker>
              <StatusMarker tone="danger">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{lang === 'en' ? 'Expired Cert' : 'شهادة منتهية'}</span>
              </StatusMarker>
            </div>
          </CardContent>
        </Card>

        {/* Form Controls */}
        <Card>
          <CardHeader>
            <CardTitle>
              {lang === 'en' ? 'Accessible Form Controls & Validation States' : 'عناصر النماذج وحالات التحقق'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ds-role-title">
                  {lang === 'en' ? 'Job Title' : 'المسمى الوظيفي'}
                </Label>
                <Input
                  id="ds-role-title"
                  value={roleTitle}
                  variant={hasError ? 'error' : 'default'}
                  onChange={(e) => {
                    setRoleTitle(e.target.value);
                    if (e.target.value.trim()) setHasError(false);
                  }}
                  placeholder={lang === 'en' ? 'e.g. HR Coordinator / Crane Operator' : 'مثال: منسق موارد بشرية / مشغل رافعة'}
                />
                {hasError && (
                  <p className="text-xs text-destructive">
                    {lang === 'en' ? 'Please enter a valid job title.' : 'يرجى إدخال مسمى وظيفي صحيح.'}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ds-track">
                  {lang === 'en' ? 'Department / Trade' : 'القسم / التخصص'}
                </Label>
                <Select
                  id="ds-track"
                  value={track}
                  onChange={(e) => setTrack(e.target.value)}
                >
                  <option value="engineering">
                    {lang === 'en' ? 'Civil & Site Engineering' : 'الهندسة المدنية والمواقع'}
                  </option>
                  <option value="hr">
                    {lang === 'en' ? 'Human Resources (HR)' : 'الموارد البشرية'}
                  </option>
                  <option value="finance">
                    {lang === 'en' ? 'Accounting & Finance' : 'المحاسبة والمالية'}
                  </option>
                  <option value="procurement">
                    {lang === 'en' ? 'Procurement & Supply' : 'المشتريات والتوريد'}
                  </option>
                  <option value="admin">
                    {lang === 'en' ? 'Administrative Assistant & Office Support' : 'المساعدة الإدارية والخدمات المكتبية'}
                  </option>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ds-scope">
                {lang === 'en' ? 'Site Logistics & Responsibilities' : 'تفاصيل العمل بالموقع والمهام'}
              </Label>
              <Textarea
                id="ds-scope"
                rows={2}
                placeholder={
                  lang === 'en'
                    ? 'Outline safety tickets, shift schedule, or ERP/Excel duties...'
                    : 'حدد الشهادات المطلوبة أو نظام المناوبات أو المهام الإدارية...'
                }
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-3">
              <div className="flex flex-wrap items-center gap-5">
                <Checkbox
                  id="ds-accomm"
                  checked={accommodation}
                  onChange={setAccommodation}
                  label={lang === 'en' ? 'Accommodation provided' : 'توفير سكن'}
                />
                <Switch
                  id="ds-public"
                  checked={publicProfile}
                  onChange={setPublicProfile}
                  label={lang === 'en' ? 'Public profile' : 'ملف عام'}
                />
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  if (!roleTitle.trim()) {
                    setHasError(true);
                    onPushToast({
                      tone: 'warning',
                      title: lang === 'en' ? 'Validation check' : 'تنبيه التحقق',
                      message:
                        lang === 'en'
                          ? 'Job title field highlighted with error state.'
                          : 'تم تمييز حقل المسمى الوظيفي بحالة الخطأ.',
                    });
                  } else {
                    onPushToast({
                      tone: 'success',
                      title: lang === 'en' ? 'Form validated' : 'تم التحقق بنجاح',
                      message: roleTitle,
                    });
                  }
                }}
              >
                {lang === 'en' ? 'Test Validation' : 'اختبار التحقق'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Data Table, Skeleton, Empty State, Dialog & Toast Controls */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>
            {lang === 'en' ? 'High-Density Table, Skeleton, Empty State & Overlays' : 'الجداول وحالات التحميل والفراغ والنوافذ'}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={loadingTable ? 'default' : 'outline'}
              onClick={() => {
                setShowEmpty(false);
                setLoadingTable(!loadingTable);
              }}
            >
              {lang === 'en' ? 'Toggle Skeleton' : 'حالة التحميل'}
            </Button>
            <Button
              size="sm"
              variant={showEmpty ? 'default' : 'outline'}
              onClick={() => {
                setLoadingTable(false);
                setShowEmpty(!showEmpty);
              }}
            >
              {lang === 'en' ? 'Toggle Empty State' : 'حالة الفراغ'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDialogOpen(true)}>
              {lang === 'en' ? 'Open Modal' : 'فتح نافذة'}
            </Button>
            <Button
              size="sm"
              variant="steel"
              onClick={() =>
                onPushToast({
                  tone: 'info',
                  title: lang === 'en' ? 'Application stage updated' : 'تم تحديث مرحلة الطلب',
                  message:
                    lang === 'en'
                      ? 'Candidate moved to Technical Interview.'
                      : 'تم نقل المرشح إلى مرحلة المقابلة الفنية.',
                })
              }
            >
              {lang === 'en' ? 'Trigger Toast' : 'إظهار تنبيه'}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loadingTable ? (
            <div className="space-y-3 rounded-xl border border-border p-4">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-4/5" />
            </div>
          ) : showEmpty ? (
            <EmptyState
              icon={<Briefcase className="h-5 w-5" aria-hidden="true" />}
              title={lang === 'en' ? 'No shortlisted candidates yet' : 'لا يوجد مرشحون في القائمة المختصرة بعد'}
              description={
                lang === 'en'
                  ? 'Review incoming applicants in the screening queue or invite verified talent from Talent Search.'
                  : 'راجع المتقدمين الجدد في مسار الفرز أو أرسل دعوات للكفاءات الموثقة.'
              }
              action={
                <Button size="sm" onClick={() => setShowEmpty(false)}>
                  {lang === 'en' ? 'Restore Sample Rows' : 'استعادة البيانات التجريبية'}
                </Button>
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{lang === 'en' ? 'Candidate' : 'المرشح'}</TableHead>
                  <TableHead>{lang === 'en' ? 'Role / Track' : 'التخصص'}</TableHead>
                  <TableHead>{lang === 'en' ? 'Credentials' : 'الشهادات'}</TableHead>
                  <TableHead className="text-end">{lang === 'en' ? 'Match' : 'التطابق'}</TableHead>
                  <TableHead>{lang === 'en' ? 'Status' : 'الحالة'}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sampleCandidates.map((row) => (
                  <TableRow key={row.name}>
                    <TableCell className="font-medium">{row.name}</TableCell>
                    <TableCell className="text-muted-foreground">{row.role}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground" dir="ltr">
                      {row.cert}
                    </TableCell>
                    <TableCell className="text-end font-mono font-semibold tabular-nums">
                      {row.score}
                    </TableCell>
                    <TableCell>
                      <StatusMarker tone={row.status}>{row.statusLabel}</StatusMarker>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={lang === 'en' ? 'Invite Candidate to Interview' : 'دعوة مرشح للمقابلة'}
        description={
          lang === 'en'
            ? 'Accessible dialog pattern with Escape key support and high-contrast borders.'
            : 'نمط نافذة حوارية متوافق مع لوحة المفاتيح وتباين الألوان.'
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="dialog-note">{lang === 'en' ? 'Interview Message' : 'رسالة المقابلة'}</Label>
            <Textarea
              id="dialog-note"
              rows={3}
              defaultValue={
                lang === 'en'
                  ? 'We reviewed your certifications and would like to schedule a 30-minute site-operations interview.'
                  : 'اطلعنا على شهاداتك ويسعدنا تحديد موعد مقابلة لمدة 30 دقيقة.'
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {lang === 'en' ? 'Cancel' : 'إلغاء'}
            </Button>
            <Button
              onClick={() => {
                setDialogOpen(false);
                onPushToast({
                  tone: 'success',
                  title: lang === 'en' ? 'Invitation sent' : 'تم إرسال الدعوة',
                  message: lang === 'en' ? 'Candidate notified via inbox & email.' : 'تم إشعار المرشح.',
                });
              }}
            >
              {lang === 'en' ? 'Send Invitation' : 'إرسال الدعوة'}
            </Button>
          </div>
        </div>
      </Dialog>
    </section>
  );
}
