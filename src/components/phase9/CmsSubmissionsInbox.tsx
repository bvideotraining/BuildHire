import { useCallback, useEffect, useState } from 'react';
import { Inbox, Mail, RefreshCw } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { CmsFormSubmissionDoc, NewsletterSubscriberDoc } from '../../lib/cmsWebsite';
import { fetchCmsFormSubmissions, fetchNewsletterSubscribers } from '../../lib/cmsWebsiteFirestore';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { EmptyState, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, type ToastItem } from '../ui/feedback-data';

interface CmsSubmissionsInboxProps {
  lang: Lang;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

export function CmsSubmissionsInbox({ lang, onPushToast }: CmsSubmissionsInboxProps) {
  const [subscribers, setSubscribers] = useState<NewsletterSubscriberDoc[]>([]);
  const [submissions, setSubmissions] = useState<CmsFormSubmissionDoc[]>([]);
  const [loading, setLoading] = useState(false);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const [subs, forms] = await Promise.all([
        fetchNewsletterSubscribers(),
        fetchCmsFormSubmissions(),
      ]);
      setSubscribers(subs);
      setSubmissions(forms);
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Could not load CMS inbox' : 'تعذر تحميل الوارد',
        message: err instanceof Error ? err.message : 'Admin permission required.',
      });
    } finally {
      setLoading(false);
    }
  }, [lang, onPushToast]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-display text-lg font-bold text-foreground">
            {lang === 'en' ? 'Form Leads & Newsletter Subscribers' : 'رسائل النماذج والمشتركون في النشرة'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {lang === 'en'
              ? 'Submissions captured from custom CMS Form blocks and Newsletter signup widgets.'
              : 'البيانات الواردة من نماذج الصفحات المخصصة وصناديق الاشتراك بالنشرة.'}
          </p>
        </div>
        <Button size="sm" variant="outline" disabled={loading} onClick={() => void loadInbox()}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{lang === 'en' ? 'Refresh Inbox' : 'تحديث'}</span>
        </Button>
      </div>

      {/* Form Submissions */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <Inbox className="h-4 w-4" aria-hidden="true" />
            <CardTitle className="text-base">
              {lang === 'en'
                ? `Page Form Submissions (${submissions.length})`
                : `رسائل نماذج الصفحات (${submissions.length})`}
            </CardTitle>
          </div>
          <CardDescription>
            {lang === 'en' ? 'Inquiries submitted from CMS pages.' : 'الاستفسارات المرسلة عبر الصفحات.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {submissions.length === 0 ? (
            <EmptyState
              icon={<Inbox className="h-5 w-5" />}
              title={lang === 'en' ? 'No form submissions yet' : 'لا توجد رسائل بعد'}
              description={
                lang === 'en'
                  ? 'Add a Form block to any custom page and submit a test inquiry to see it here.'
                  : 'أضف كتلة نموذج لأي صفحة مخصصة لتظهر الرسائل هنا.'
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{lang === 'en' ? 'Contact' : 'المرسل'}</TableHead>
                  <TableHead>{lang === 'en' ? 'Source Page' : 'الصفحة'}</TableHead>
                  <TableHead>{lang === 'en' ? 'Message' : 'الرسالة'}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {submissions.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <p className="font-semibold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">{item.email}</p>
                      {(item.company || item.phone) && (
                        <p className="text-[11px] text-muted-foreground">
                          {[item.company, item.phone].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="text-xs font-medium text-foreground">{item.pageTitle}</p>
                      <p className="text-[11px] text-muted-foreground">{item.formTitle}</p>
                    </TableCell>
                    <TableCell>
                      <p className="max-w-md text-xs text-muted-foreground whitespace-pre-line">
                        {item.message}
                      </p>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Newsletter Subscribers */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-primary">
            <Mail className="h-4 w-4" aria-hidden="true" />
            <CardTitle className="text-base">
              {lang === 'en'
                ? `Newsletter Subscribers (${subscribers.length})`
                : `المشتركون في النشرة (${subscribers.length})`}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {subscribers.length === 0 ? (
            <EmptyState
              icon={<Mail className="h-5 w-5" />}
              title={lang === 'en' ? 'No subscribers yet' : 'لا يوجد مشتركون بعد'}
              description={
                lang === 'en'
                  ? 'Visitors subscribing from Newsletter blocks or the Blog sidebar appear here.'
                  : 'يظهر هنا الزوار المشتركون من النشرة أو الشريط الجانبي للمدونة.'
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{lang === 'en' ? 'Email' : 'البريد الإلكتروني'}</TableHead>
                  <TableHead>{lang === 'en' ? 'Name' : 'الاسم'}</TableHead>
                  <TableHead>{lang === 'en' ? 'Source' : 'المصدر'}</TableHead>
                  <TableHead>{lang === 'en' ? 'Status' : 'الحالة'}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subscribers.map((sub) => (
                  <TableRow key={sub.id}>
                    <TableCell className="font-mono text-xs">{sub.email}</TableCell>
                    <TableCell className="text-xs">{sub.name || '—'}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {sub.sourceSlug}
                    </TableCell>
                    <TableCell>
                      <StatusMarker tone={sub.status === 'SUBSCRIBED' ? 'verified' : 'neutral'}>
                        {sub.status}
                      </StatusMarker>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
