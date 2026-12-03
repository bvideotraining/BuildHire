import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Database, Edit3, Plus, RotateCcw, Save, Search, Sliders, Trash2 } from 'lucide-react';
import type { Lang } from '../../data/productPlan';
import type { AssessmentDifficultyId, AssessmentTrackId } from '../../db/seedAssessmentQuestions';
import {
  deleteAssessmentQuestion,
  saveAllTestTrackConfigs,
  saveAssessmentQuestion,
  saveTestTrackConfig,
  seedAssessmentQuestionsToFirestore,
  type AssessmentQuestionDoc,
  type TestTrackConfigDoc,
} from '../../lib/assessmentsFirestore';
import {
  clampAssessmentDurationMinutes,
  clampAssessmentQuestionCount,
  DEFAULT_ASSESSMENT_MINUTES,
  DEFAULT_ASSESSMENT_QUESTIONS,
  MAX_ASSESSMENT_MINUTES,
  MAX_ASSESSMENT_QUESTIONS,
  MIN_ASSESSMENT_MINUTES,
  MIN_ASSESSMENT_QUESTIONS,
} from '../../lib/scoringEngine';
import { ProtectedRoute } from '../phase4/ProtectedRoute';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatusMarker } from '../ui/card';
import { EmptyState, ToastItem } from '../ui/feedback-data';
import { Input, Label, Select, Switch, Textarea } from '../ui/form-controls';

interface AdminQuestionBankProps {
  lang: Lang;
  tracks: TestTrackConfigDoc[];
  questions: AssessmentQuestionDoc[];
  onReloadQuestions: () => Promise<void>;
  onReloadTracks: () => Promise<void>;
  onPushToast: (toast: Omit<ToastItem, 'id'>) => void;
  onJumpToAuth: () => void;
}

const TRACK_LABELS: Record<AssessmentTrackId, { en: string; ar: string }> = {
  ENGLISH_CEFR: { en: 'English Proficiency (CEFR)', ar: 'اللغة الإنجليزية (CEFR)' },
  COGNITIVE_APTITUDE: { en: 'Cognitive & Numerical Aptitude', ar: 'القدرات الذهنية والعددية' },
  MICROSOFT_EXCEL: { en: 'Microsoft Excel (BOQ & Finance)', ar: 'مايكروسوفت إكسل' },
  AUTOCAD: { en: 'Autodesk AutoCAD 2D/3D', ar: 'أوتوكاد 2D/3D' },
  REVIT: { en: 'Autodesk Revit BIM', ar: 'ريفيت BIM' },
  PRIMAVERA_P6: { en: 'Oracle Primavera P6', ar: 'بريمافيرا P6' },
};

const DIFFICULTIES_BY_TRACK: Record<AssessmentTrackId, AssessmentDifficultyId[]> = {
  ENGLISH_CEFR: ['A2', 'B1', 'B2', 'C1'],
  COGNITIVE_APTITUDE: ['STANDARD', 'ADVANCED'],
  MICROSOFT_EXCEL: ['STANDARD', 'ADVANCED'],
  AUTOCAD: ['STANDARD', 'ADVANCED'],
  REVIT: ['STANDARD', 'ADVANCED'],
  PRIMAVERA_P6: ['STANDARD', 'ADVANCED'],
};

interface QuestionFormState {
  id?: string;
  track: AssessmentTrackId;
  difficulty: AssessmentDifficultyId;
  promptEn: string;
  promptAr: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  isActive: boolean;
}

const INITIAL_FORM: QuestionFormState = {
  track: 'ENGLISH_CEFR',
  difficulty: 'B1',
  promptEn: '',
  promptAr: '',
  optionA: '',
  optionB: '',
  optionC: '',
  optionD: '',
  correctIndex: 0,
  explanation: '',
  isActive: true,
};

export function AdminQuestionBank({
  lang,
  tracks,
  questions,
  onReloadQuestions,
  onReloadTracks,
  onPushToast,
  onJumpToAuth,
}: AdminQuestionBankProps) {
  const [filterTrack, setFilterTrack] = useState<'ALL' | AssessmentTrackId>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [form, setForm] = useState<QuestionFormState>(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Admin assessment session setup state (questions count & time per track)
  const [trackDrafts, setTrackDrafts] = useState<
    Record<string, { questionCount: string; durationMinutes: string }>
  >({});
  const [bulkQuestions, setBulkQuestions] = useState(String(DEFAULT_ASSESSMENT_QUESTIONS));
  const [bulkMinutes, setBulkMinutes] = useState(String(DEFAULT_ASSESSMENT_MINUTES));
  const [savingTrackId, setSavingTrackId] = useState<string | null>(null);
  const [savingBulk, setSavingBulk] = useState(false);

  useEffect(() => {
    const next: Record<string, { questionCount: string; durationMinutes: string }> = {};
    for (const t of tracks) {
      next[t.id] = {
        questionCount: String(t.questionCount),
        durationMinutes: String(t.durationMinutes),
      };
    }
    setTrackDrafts(next);
  }, [tracks]);

  const activeCountsByTrack = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of questions) {
      if (q.isActive) {
        counts[q.track] = (counts[q.track] ?? 0) + 1;
      }
    }
    return counts;
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    return questions.filter((q) => {
      if (filterTrack !== 'ALL' && q.track !== filterTrack) return false;
      if (!qLower) return true;
      return (
        q.promptEn.toLowerCase().includes(qLower) ||
        q.promptAr.toLowerCase().includes(qLower) ||
        q.id.toLowerCase().includes(qLower)
      );
    });
  }, [questions, filterTrack, searchQuery]);

  const firestoreCount = useMemo(
    () => questions.filter((q) => q.source === 'firestore').length,
    [questions]
  );

  const handleTrackChange = (nextTrack: AssessmentTrackId) => {
    const validDiffs = DIFFICULTIES_BY_TRACK[nextTrack];
    setForm((prev) => ({
      ...prev,
      track: nextTrack,
      difficulty: validDiffs.includes(prev.difficulty) ? prev.difficulty : validDiffs[0],
    }));
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const count = await seedAssessmentQuestionsToFirestore();
      await onReloadQuestions();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Question bank seeded' : 'تمت تعبئة بنك الأسئلة',
        message:
          lang === 'en'
            ? `${count} bilingual assessment questions persisted to Firestore.`
            : `تم حفظ ${count} سؤالاً ثنائي اللغة في قاعدة البيانات.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Seed failed' : 'فشل التهيئة',
        message: err instanceof Error ? err.message : 'Admin role required in Firestore.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !form.promptEn.trim() ||
      !form.optionA.trim() ||
      !form.optionB.trim() ||
      !form.optionC.trim() ||
      !form.optionD.trim()
    ) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Missing fields' : 'حقول ناقصة',
        message:
          lang === 'en'
            ? 'Provide the English prompt and all four answer options.'
            : 'يرجى إدخال نص السؤال والخيارات الأربعة.',
      });
      return;
    }

    setSaving(true);
    try {
      await saveAssessmentQuestion({
        id: form.id,
        track: form.track,
        difficulty: form.difficulty,
        promptEn: form.promptEn,
        promptAr: form.promptAr || form.promptEn,
        optionA: form.optionA,
        optionB: form.optionB,
        optionC: form.optionC,
        optionD: form.optionD,
        correctIndex: form.correctIndex,
        explanation: form.explanation,
        isActive: form.isActive,
      });
      await onReloadQuestions();
      onPushToast({
        tone: 'success',
        title: form.id
          ? lang === 'en'
            ? 'Question updated'
            : 'تم تحديث السؤال'
          : lang === 'en'
            ? 'Question created'
            : 'تم إنشاء السؤال',
        message: TRACK_LABELS[form.track][lang],
      });
      setForm({
        ...INITIAL_FORM,
        track: form.track,
        difficulty: DIFFICULTIES_BY_TRACK[form.track][0],
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save failed' : 'تعذر الحفظ',
        message: err instanceof Error ? err.message : 'Unable to save question.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (q: AssessmentQuestionDoc) => {
    setForm({
      id: q.id,
      track: q.track,
      difficulty: q.difficulty,
      promptEn: q.promptEn,
      promptAr: q.promptAr,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      isActive: q.isActive,
    });
    const el = document.getElementById('admin-question-editor');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDelete = async (questionId: string) => {
    setDeletingId(questionId);
    try {
      await deleteAssessmentQuestion(questionId);
      await onReloadQuestions();
      onPushToast({
        tone: 'info',
        title: lang === 'en' ? 'Question deleted' : 'تم حذف السؤال',
        message: questionId,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Delete failed' : 'فشل الحذف',
        message: err instanceof Error ? err.message : 'Only persisted Firestore questions can be deleted.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveSingleTrackConfig = async (track: TestTrackConfigDoc) => {
    const draft = trackDrafts[track.id];
    const nextQ = clampAssessmentQuestionCount(draft?.questionCount ?? track.questionCount);
    const nextM = clampAssessmentDurationMinutes(draft?.durationMinutes ?? track.durationMinutes);

    setSavingTrackId(track.id);
    try {
      await saveTestTrackConfig(track, {
        questionCount: nextQ,
        durationMinutes: nextM,
      });
      await onReloadTracks();
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'Assessment setup saved' : 'تم حفظ إعدادات الاختبار',
        message: `${lang === 'ar' ? track.titleAr : track.titleEn} · ${nextQ} Q / ${nextM} min`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Save failed' : 'فشل الحفظ',
        message: err instanceof Error ? err.message : 'Admin role required in Firestore.',
      });
    } finally {
      setSavingTrackId(null);
    }
  };

  const handleApplyBulkConfig = async (override?: { questionCount: number; durationMinutes: number }) => {
    const nextQ = clampAssessmentQuestionCount(override?.questionCount ?? bulkQuestions);
    const nextM = clampAssessmentDurationMinutes(override?.durationMinutes ?? bulkMinutes);

    setSavingBulk(true);
    try {
      await saveAllTestTrackConfigs(tracks, {
        questionCount: nextQ,
        durationMinutes: nextM,
      });
      await onReloadTracks();
      setBulkQuestions(String(nextQ));
      setBulkMinutes(String(nextM));
      onPushToast({
        tone: 'success',
        title: lang === 'en' ? 'All assessment tracks updated' : 'تم تحديث جميع المسارات',
        message:
          lang === 'en'
            ? `${tracks.length} tracks configured to ${nextQ} questions and ${nextM} minutes.`
            : `تم ضبط ${tracks.length} مسارات على ${nextQ} أسئلة و${nextM} دقيقة.`,
      });
    } catch (err) {
      onPushToast({
        tone: 'warning',
        title: lang === 'en' ? 'Bulk update failed' : 'فشل التحديث الجماعي',
        message: err instanceof Error ? err.message : 'Admin role required in Firestore.',
      });
    } finally {
      setSavingBulk(false);
    }
  };

  return (
    <ProtectedRoute lang={lang} allowedRoles={['ADMIN']} onRequestAuth={onJumpToAuth}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">
              {lang === 'en'
                ? 'Admin Assessment Setup & Question Bank'
                : 'إعداد الاختبارات وبنك الأسئلة (المدير)'}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {lang === 'en'
                ? `${questions.length} total questions · ${firestoreCount} persisted in Firestore · Configure questions per attempt & exam duration`
                : `${questions.length} سؤال إجمالاً · ${firestoreCount} محفوظة في Firestore · ضبط عدد الأسئلة ومدة الاختبار لكل مسار`}
            </p>
          </div>
          <Button size="sm" variant="outline" disabled={seeding} onClick={() => void handleSeedDefaults()}>
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {seeding
                ? lang === 'en'
                  ? 'Seeding Firestore...'
                  : 'جارٍ الحفظ...'
                : lang === 'en'
                  ? 'Seed 30 Default Questions to Firestore'
                  : 'تعبئة 30 سؤالاً افتراضياً في Firestore'}
            </span>
          </Button>
        </div>

        {/* Assessment Setup: Question Count & Duration per Track */}
        <Card id="admin-assessment-setup">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>
                    {lang === 'en'
                      ? 'Assessment Setup · Questions & Time Limit'
                      : 'إعداد التقييم · عدد الأسئلة ووقت الاختبار'}
                  </span>
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Control how many randomized questions candidates receive and the countdown timer duration (minutes) saved to Firestore testBank.'
                    : 'تحكم في عدد الأسئلة العشوائية ومدة العد التنازلي بالدقائق لكل مسار وحفظها مباشرة في قاعدة البيانات.'}
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={savingBulk}
                onClick={() =>
                  void handleApplyBulkConfig({
                    questionCount: DEFAULT_ASSESSMENT_QUESTIONS,
                    durationMinutes: DEFAULT_ASSESSMENT_MINUTES,
                  })
                }
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'en' ? 'Reset All (5Q / 5m)' : 'إعادة الافتراضي (5 أسئلة / 5 د)'}
                </span>
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Bulk Apply Bar */}
            <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-secondary/40 p-3.5">
              <div className="min-w-[160px] flex-1 space-y-1">
                <Label htmlFor="bulk-q-count">
                  {lang === 'en'
                    ? `Questions per Session (${MIN_ASSESSMENT_QUESTIONS}–${MAX_ASSESSMENT_QUESTIONS})`
                    : `عدد الأسئلة بالجلسة (${MIN_ASSESSMENT_QUESTIONS}–${MAX_ASSESSMENT_QUESTIONS})`}
                </Label>
                <Input
                  id="bulk-q-count"
                  type="number"
                  inputSize="sm"
                  min={MIN_ASSESSMENT_QUESTIONS}
                  max={MAX_ASSESSMENT_QUESTIONS}
                  value={bulkQuestions}
                  onChange={(e) => setBulkQuestions(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>

              <div className="min-w-[160px] flex-1 space-y-1">
                <Label htmlFor="bulk-duration-min">
                  {lang === 'en'
                    ? `Assessment Time (${MIN_ASSESSMENT_MINUTES}–${MAX_ASSESSMENT_MINUTES} min)`
                    : `مدة الاختبار (${MIN_ASSESSMENT_MINUTES}–${MAX_ASSESSMENT_MINUTES} دقيقة)`}
                </Label>
                <Input
                  id="bulk-duration-min"
                  type="number"
                  inputSize="sm"
                  min={MIN_ASSESSMENT_MINUTES}
                  max={MAX_ASSESSMENT_MINUTES}
                  value={bulkMinutes}
                  onChange={(e) => setBulkMinutes(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>

              <Button
                size="sm"
                disabled={savingBulk}
                onClick={() => void handleApplyBulkConfig()}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {savingBulk
                    ? lang === 'en'
                      ? 'Applying...'
                      : 'جارٍ التطبيق...'
                    : lang === 'en'
                      ? 'Apply to All 6 Tracks'
                      : 'تطبيق على جميع المسارات'}
                </span>
              </Button>
            </div>

            {/* Per-track Configuration Rows */}
            <div className="grid gap-3 md:grid-cols-2">
              {tracks.map((track) => {
                const draft = trackDrafts[track.id] ?? {
                  questionCount: String(track.questionCount),
                  durationMinutes: String(track.durationMinutes),
                };
                const activeBankCount = activeCountsByTrack[track.track] ?? 0;
                const parsedQ = clampAssessmentQuestionCount(draft.questionCount);
                const exceedsBank = activeBankCount > 0 && parsedQ > activeBankCount;
                const isDirty =
                  Number(draft.questionCount) !== track.questionCount ||
                  Number(draft.durationMinutes) !== track.durationMinutes;

                return (
                  <div
                    key={track.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {lang === 'ar' ? track.titleAr : track.titleEn}
                        </p>
                        <StatusMarker tone={track.source === 'firestore' ? 'verified' : 'neutral'}>
                          {track.source === 'firestore'
                            ? lang === 'en'
                              ? 'Custom (Firestore)'
                              : 'مخصص (Firestore)'
                            : lang === 'en'
                              ? 'Default'
                              : 'افتراضي'}
                        </StatusMarker>
                      </div>
                      <p className="font-mono text-xs tabular-nums text-muted-foreground">
                        {activeBankCount}{' '}
                        {lang === 'en' ? 'active questions in bank' : 'سؤالاً نشطاً في البنك'}
                      </p>
                      {exceedsBank && (
                        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                          {lang === 'en'
                            ? `Draws all ${activeBankCount} available active questions until more are added.`
                            : `سيتم سحب ${activeBankCount} أسئلة متاحة حالياً حتى إضافة المزيد.`}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:items-end">
                      <div className="space-y-1">
                        <Label htmlFor={`cfg-q-${track.id}`}>
                          {lang === 'en' ? 'Questions' : 'عدد الأسئلة'}
                        </Label>
                        <Input
                          id={`cfg-q-${track.id}`}
                          type="number"
                          inputSize="sm"
                          min={MIN_ASSESSMENT_QUESTIONS}
                          max={MAX_ASSESSMENT_QUESTIONS}
                          value={draft.questionCount}
                          onChange={(e) =>
                            setTrackDrafts((prev) => ({
                              ...prev,
                              [track.id]: {
                                ...draft,
                                questionCount: e.target.value,
                              },
                            }))
                          }
                          className="font-mono tabular-nums"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor={`cfg-m-${track.id}`} className="flex items-center gap-1">
                          <Clock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                          <span>{lang === 'en' ? 'Time (min)' : 'الوقت (دقيقة)'}</span>
                        </Label>
                        <Input
                          id={`cfg-m-${track.id}`}
                          type="number"
                          inputSize="sm"
                          min={MIN_ASSESSMENT_MINUTES}
                          max={MAX_ASSESSMENT_MINUTES}
                          value={draft.durationMinutes}
                          onChange={(e) =>
                            setTrackDrafts((prev) => ({
                              ...prev,
                              [track.id]: {
                                ...draft,
                                durationMinutes: e.target.value,
                              },
                            }))
                          }
                          className="font-mono tabular-nums"
                        />
                      </div>

                      <Button
                        size="sm"
                        variant={isDirty ? 'default' : 'outline'}
                        disabled={savingTrackId === track.id}
                        onClick={() => void handleSaveSingleTrackConfig(track)}
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {savingTrackId === track.id
                            ? lang === 'en'
                              ? 'Saving...'
                              : 'حفظ...'
                            : lang === 'en'
                              ? 'Save'
                              : 'حفظ'}
                        </span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Card id="admin-question-editor">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>
                  {form.id
                    ? lang === 'en'
                      ? `Edit Question (${form.id})`
                      : `تعديل السؤال (${form.id})`
                    : lang === 'en'
                      ? 'Add New Assessment Question'
                      : 'إضافة سؤال تقييم جديد'}
                </CardTitle>
                <CardDescription>
                  {lang === 'en'
                    ? 'Create or update bilingual multiple-choice questions for timed randomized sessions.'
                    : 'إنشاء أو تحديث أسئلة اختيار من متعدد ثنائية اللغة لجلسات الاختبار العشوائية المؤقتة.'}
                </CardDescription>
              </div>
              {form.id && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setForm(INITIAL_FORM)}
                >
                  {lang === 'en' ? 'Cancel Edit' : 'إلغاء التعديل'}
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSaveQuestion} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="q-track">{lang === 'en' ? 'Assessment Track' : 'المسار'}</Label>
                  <Select
                    id="q-track"
                    value={form.track}
                    onChange={(e) => handleTrackChange(e.target.value as AssessmentTrackId)}
                  >
                    {(Object.keys(TRACK_LABELS) as AssessmentTrackId[]).map((t) => (
                      <option key={t} value={t}>
                        {TRACK_LABELS[t][lang]}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="q-diff">
                    {lang === 'en' ? 'CEFR / Difficulty Level' : 'المستوى / الصعوبة'}
                  </Label>
                  <Select
                    id="q-diff"
                    value={form.difficulty}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        difficulty: e.target.value as AssessmentDifficultyId,
                      }))
                    }
                  >
                    {DIFFICULTIES_BY_TRACK[form.track].map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="q-correct">{lang === 'en' ? 'Correct Option' : 'الإجابة الصحيحة'}</Label>
                  <Select
                    id="q-correct"
                    value={String(form.correctIndex)}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        correctIndex: Number(e.target.value) as 0 | 1 | 2 | 3,
                      }))
                    }
                  >
                    <option value="0">{lang === 'en' ? 'Option A' : 'الخيار أ'}</option>
                    <option value="1">{lang === 'en' ? 'Option B' : 'الخيار ب'}</option>
                    <option value="2">{lang === 'en' ? 'Option C' : 'الخيار ج'}</option>
                    <option value="3">{lang === 'en' ? 'Option D' : 'الخيار د'}</option>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="q-prompt-en">
                    {lang === 'en' ? 'Prompt (English)' : 'نص السؤال (بالإنجليزية)'}
                  </Label>
                  <Textarea
                    id="q-prompt-en"
                    value={form.promptEn}
                    onChange={(e) => setForm((p) => ({ ...p, promptEn: e.target.value }))}
                    placeholder="Enter question stem in English..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="q-prompt-ar">
                    {lang === 'en' ? 'Prompt (Arabic)' : 'نص السؤال (بالعربية)'}
                  </Label>
                  <Textarea
                    id="q-prompt-ar"
                    dir="rtl"
                    value={form.promptAr}
                    onChange={(e) => setForm((p) => ({ ...p, promptAr: e.target.value }))}
                    placeholder="أدخل نص السؤال بالعربية..."
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="q-opt-a">{lang === 'en' ? 'Option A' : 'الخيار أ'}</Label>
                  <Input
                    id="q-opt-a"
                    value={form.optionA}
                    onChange={(e) => setForm((p) => ({ ...p, optionA: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="q-opt-b">{lang === 'en' ? 'Option B' : 'الخيار ب'}</Label>
                  <Input
                    id="q-opt-b"
                    value={form.optionB}
                    onChange={(e) => setForm((p) => ({ ...p, optionB: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="q-opt-c">{lang === 'en' ? 'Option C' : 'الخيار ج'}</Label>
                  <Input
                    id="q-opt-c"
                    value={form.optionC}
                    onChange={(e) => setForm((p) => ({ ...p, optionC: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="q-opt-d">{lang === 'en' ? 'Option D' : 'الخيار د'}</Label>
                  <Input
                    id="q-opt-d"
                    value={form.optionD}
                    onChange={(e) => setForm((p) => ({ ...p, optionD: e.target.value }))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="q-explanation">
                  {lang === 'en' ? 'Answer Explanation (shown after grading)' : 'شرح الإجابة (يظهر بعد التصحيح)'}
                </Label>
                <Input
                  id="q-explanation"
                  value={form.explanation}
                  onChange={(e) => setForm((p) => ({ ...p, explanation: e.target.value }))}
                  placeholder={
                    lang === 'en'
                      ? 'Explain why the correct answer applies in site/office practice...'
                      : 'اشرح سبب صحة الإجابة المختارة...'
                  }
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <Switch
                  id="q-active-switch"
                  checked={form.isActive}
                  onChange={(checked) => setForm((p) => ({ ...p, isActive: checked }))}
                  label={
                    lang === 'en'
                      ? 'Include in active randomized exam pool'
                      : 'تضمين السؤال في السحب العشوائي النشط'
                  }
                />
                <Button type="submit" disabled={saving}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {saving
                      ? lang === 'en'
                        ? 'Saving...'
                        : 'جارٍ الحفظ...'
                      : form.id
                        ? lang === 'en'
                          ? 'Update Question'
                          : 'حفظ التعديلات'
                        : lang === 'en'
                          ? 'Save Question to Firestore'
                          : 'إضافة السؤال إلى Firestore'}
                  </span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>
                {lang === 'en' ? 'Question Bank Directory' : 'قائمة أسئلة التقييم'}
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-56">
                  <Search
                    className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    inputSize="sm"
                    className="ps-8"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={lang === 'en' ? 'Search questions...' : 'بحث في الأسئلة...'}
                  />
                </div>
                <Select
                  inputSize="sm"
                  className="w-52"
                  value={filterTrack}
                  onChange={(e) => setFilterTrack(e.target.value as 'ALL' | AssessmentTrackId)}
                >
                  <option value="ALL">{lang === 'en' ? 'All Tracks' : 'كل المسارات'}</option>
                  {(Object.keys(TRACK_LABELS) as AssessmentTrackId[]).map((t) => (
                    <option key={t} value={t}>
                      {TRACK_LABELS[t][lang]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-3">
            {filteredQuestions.length === 0 ? (
              <EmptyState
                icon={<Database className="h-5 w-5" />}
                title={lang === 'en' ? 'No matching questions' : 'لا توجد أسئلة مطابقة'}
                description={
                  lang === 'en'
                    ? 'Adjust the track filter or add a new question above.'
                    : 'قم بتغيير مسار التصفية أو أضف سؤالاً جديداً.'
                }
              />
            ) : (
              filteredQuestions.map((q) => {
                const options = [q.optionA, q.optionB, q.optionC, q.optionD];
                return (
                  <div
                    key={q.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-secondary/30 p-4 sm:flex-row sm:items-start"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono font-medium text-foreground">{q.id}</span>
                        <span>·</span>
                        <span>{TRACK_LABELS[q.track][lang]}</span>
                        <StatusMarker tone="featured">{q.difficulty}</StatusMarker>
                        <StatusMarker tone={q.isActive ? 'verified' : 'neutral'}>
                          {q.isActive
                            ? lang === 'en'
                              ? 'Active'
                              : 'نشط'
                            : lang === 'en'
                              ? 'Paused'
                              : 'موقوف'}
                        </StatusMarker>
                        <StatusMarker tone={q.source === 'firestore' ? 'verified' : 'urgent'}>
                          {q.source === 'firestore' ? 'Firestore' : 'Catalog'}
                        </StatusMarker>
                      </div>
                      <p className="text-sm font-semibold text-foreground">
                        {lang === 'ar' ? q.promptAr : q.promptEn}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {lang === 'en' ? 'Correct:' : 'الإجابة الصحيحة:'}{' '}
                        <span className="font-medium text-foreground">
                          {options[q.correctIndex]}
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => handleEdit(q)}>
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Edit' : 'تعديل'}</span>
                      </Button>
                      {q.source === 'firestore' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={deletingId === q.id}
                          onClick={() => void handleDelete(q.id)}
                          className="border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
