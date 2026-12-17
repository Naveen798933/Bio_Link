import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Archive,
  CheckCircle2,
  Copy,
  Edit3,
  Eye,
  FileSpreadsheet,
  HelpCircle,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { adminFetch } from '../lib/adminApi';
import { parseCsvMatrix, splitCommaList } from '../utils/cmsHelpers';
import { PaginationBar, StatusBadge } from './common/CmsPrimitives';
import type {
  AdminQuestion,
  AdminQuestionOption,
  AdminTestCase,
  QuickActionKind,
} from '../types/cms';

type QuestionFormState = {
  id?: string;
  dayNumber: number;
  conceptId: string;
  questionType: AdminQuestion['questionType'];
  difficulty: AdminQuestion['difficulty'];
  questionText: string;
  codeSnippet: string;
  starterCode: string;
  options: AdminQuestionOption[];
  correctOptionIds: string[];
  acceptedTextAnswersText: string;
  referenceSolution: string;
  sampleTestCases: AdminTestCase[];
  hiddenTestCases: AdminTestCase[];
  explanationEnglish: string;
  explanationTenglish: string;
  maxMarks: number;
  estimatedSeconds: number;
  publicationStatus: 'draft' | 'published' | 'archived';
};

function createDefaultQuestionForm(day = 1): QuestionFormState {
  return {
    dayNumber: day,
    conceptId: `day-${String(day).padStart(2, '0')}-core`,
    questionType: 'single_mcq',
    difficulty: 'beginner',
    questionText: '',
    codeSnippet: '',
    starterCode: '',
    options: [
      { id: 'a', text: '' },
      { id: 'b', text: '' },
      { id: 'c', text: '' },
      { id: 'd', text: '' },
    ],
    correctOptionIds: ['a'],
    acceptedTextAnswersText: '',
    referenceSolution: '',
    sampleTestCases: [
      { id: 'sample-1', stdin: '', expectedOutput: '', isHidden: false, marksWeight: 1, normalizeWhitespace: true },
    ],
    hiddenTestCases: [],
    explanationEnglish: '',
    explanationTenglish: '',
    maxMarks: 1,
    estimatedSeconds: 45,
    publicationStatus: 'draft',
  };
}

function mapQuestionToForm(q: AdminQuestion): QuestionFormState {
  return {
    id: q.id,
    dayNumber: q.dayNumber,
    conceptId: q.conceptId,
    questionType: q.questionType,
    difficulty: q.difficulty,
    questionText: q.questionText,
    codeSnippet: q.codeSnippet ?? '',
    starterCode: q.starterCode ?? '',
    options: q.options?.length
      ? q.options
      : [
          { id: 'a', text: '' },
          { id: 'b', text: '' },
        ],
    correctOptionIds: q.correctOptionIds ?? [],
    acceptedTextAnswersText: (q.acceptedTextAnswers ?? []).join(', '),
    referenceSolution: q.referenceSolution ?? '',
    sampleTestCases: q.sampleTestCases?.length ? q.sampleTestCases : [],
    hiddenTestCases: q.hiddenTestCases?.length ? q.hiddenTestCases : [],
    explanationEnglish: q.explanationEnglish ?? '',
    explanationTenglish: q.explanationTenglish ?? '',
    maxMarks: q.maxMarks ?? 1,
    estimatedSeconds: q.estimatedSeconds ?? 45,
    publicationStatus: q.status,
  };
}

export function QuestionBankSection({
  pendingQuickAction,
  onClearQuickAction,
  onDirtyChange,
  onToast,
}: {
  pendingQuickAction?: QuickActionKind | null;
  onClearQuickAction?: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onToast: (msg: string) => void;
}) {
  const [questions, setQuestions] = useState<AdminQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [q, setQ] = useState('');
  const [filterDay, setFilterDay] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterDifficulty, setFilterDifficulty] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<QuestionFormState>(() => createDefaultQuestionForm());
  const [saving, setSaving] = useState(false);
  const [previewQuestion, setPreviewQuestion] = useState<QuestionFormState | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importTab, setImportTab] = useState<'csv' | 'json'>('csv');
  const [importRaw, setImportRaw] = useState('');
  const [parsedImportRows, setParsedImportRows] = useState<Array<Record<string, unknown>>>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    onDirtyChange(editorOpen);
  }, [editorOpen, onDirtyChange]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('pageSize', String(pageSize));
      if (q.trim()) qs.set('q', q.trim());
      if (filterDay) qs.set('day', filterDay);
      if (filterType) qs.set('type', filterType);
      if (filterDifficulty) qs.set('difficulty', filterDifficulty);
      if (filterStatus) qs.set('status', filterStatus);

      const res = await adminFetch<{ questions: AdminQuestion[]; total: number }>(
        `/api/admin/questions?${qs.toString()}`
      );
      setQuestions(res.questions);
      setTotal(res.total);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load questions');
    } finally {
      setLoading(false);
    }
  }, [page, q, filterDay, filterType, filterDifficulty, filterStatus, onToast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (pendingQuickAction === 'add-question') {
      setForm(createDefaultQuestionForm(1));
      setEditorOpen(true);
      onClearQuickAction?.();
    }
  }, [pendingQuickAction, onClearQuickAction]);

  const isMcqType =
    form.questionType === 'single_mcq' ||
    form.questionType === 'multi_mcq' ||
    form.questionType === 'true_false' ||
    form.questionType === 'predict_output';

  const isCodingType =
    form.questionType === 'write_program' ||
    form.questionType === 'complete_code' ||
    form.questionType === 'find_error';

  const handleTypeChange = (nextType: AdminQuestion['questionType']) => {
    setForm((prev) => {
      if (nextType === 'true_false') {
        return {
          ...prev,
          questionType: nextType,
          options: [
            { id: 'true', text: 'True' },
            { id: 'false', text: 'False' },
          ],
          correctOptionIds: ['true'],
        };
      }
      return { ...prev, questionType: nextType };
    });
  };

  const handleSaveQuestion = async (
    e: FormEvent,
    overrideStatus?: 'draft' | 'published'
  ) => {
    e.preventDefault();
    if (!form.questionText.trim() || form.explanationEnglish.trim().length < 5) {
      onToast('Question text and explanation (>= 5 chars) are required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        dayNumber: Number(form.dayNumber),
        conceptId: form.conceptId.trim() || `day-${String(form.dayNumber).padStart(2, '0')}`,
        questionType: form.questionType,
        difficulty: form.difficulty,
        questionText: form.questionText.trim(),
        codeSnippet: form.codeSnippet.trim() || undefined,
        starterCode: form.starterCode.trim() || undefined,
        options: isMcqType
          ? form.options.filter((o) => o.text.trim().length > 0)
          : undefined,
        correctOptionIds: isMcqType ? form.correctOptionIds : undefined,
        acceptedTextAnswers:
          form.questionType === 'fill_blank'
            ? splitCommaList(form.acceptedTextAnswersText)
            : undefined,
        referenceSolution: form.referenceSolution.trim() || undefined,
        sampleTestCases: isCodingType
          ? form.sampleTestCases.filter((tc) => tc.expectedOutput.trim() !== '')
          : undefined,
        hiddenTestCases: isCodingType
          ? form.hiddenTestCases.filter((tc) => tc.expectedOutput.trim() !== '')
          : undefined,
        explanationEnglish: form.explanationEnglish.trim(),
        explanationTenglish: form.explanationTenglish.trim() || undefined,
        maxMarks: Number(form.maxMarks || 1),
        estimatedSeconds: Number(form.estimatedSeconds || 45),
        publicationStatus: overrideStatus ?? form.publicationStatus,
      };

      const saved = await adminFetch<AdminQuestion>(
        form.id ? `/api/admin/questions/${form.id}` : '/api/admin/questions',
        {
          method: form.id ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        }
      );

      setEditorOpen(false);
      onToast(
        form.id
          ? `Question updated cleanly to v${saved.version}`
          : 'Question created'
      );
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save question');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    id: string,
    status: 'draft' | 'published' | 'archived'
  ) => {
    try {
      await adminFetch(`/api/admin/questions/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onToast(`Question marked ${status}`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleDuplicate = async (id: string) => {
    try {
      await adminFetch(`/api/admin/questions/${id}/duplicate`, { method: 'POST' });
      onToast('Question duplicated as draft');
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Duplicate failed');
    }
  };

  const validateImportInput = (raw: string, mode: 'csv' | 'json') => {
    setImportRaw(raw);
    const errors: string[] = [];
    const items: Array<Record<string, unknown>> = [];

    if (!raw.trim()) {
      setParsedImportRows([]);
      setImportErrors([]);
      return;
    }

    if (mode === 'json') {
      try {
        const parsed = JSON.parse(raw);
        const arr = Array.isArray(parsed) ? parsed : parsed?.questions;
        if (!Array.isArray(arr)) {
          errors.push('JSON must be an array or { "questions": [...] }');
        } else {
          arr.forEach((row, idx) => {
            if (!row?.questionText || !row?.dayNumber || !row?.explanationEnglish) {
              errors.push(`Row ${idx + 1}: missing dayNumber, questionText, or explanationEnglish`);
            } else {
              items.push(row);
            }
          });
        }
      } catch (e) {
        errors.push(`Invalid JSON syntax: ${e instanceof Error ? e.message : 'parse error'}`);
      }
    } else {
      const matrix = parseCsvMatrix(raw);
      if (matrix.length < 2) {
        errors.push('CSV requires a header row plus at least 1 data row.');
      } else {
        const headers = matrix[0].map((h) => h.trim());
        for (let r = 1; r < matrix.length; r += 1) {
          const cols = matrix[r];
          const record: Record<string, string> = {};
          headers.forEach((h, i) => {
            record[h] = cols[i] ?? '';
          });
          const dayNum = Number(record.dayNumber || 1);
          const qText = record.questionText || '';
          const exp = record.explanationEnglish || '';
          if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 100) {
            errors.push(`Row ${r + 1}: invalid dayNumber`);
            continue;
          }
          if (qText.length < 5 || exp.length < 5) {
            errors.push(`Row ${r + 1}: questionText and explanationEnglish must be >= 5 chars`);
            continue;
          }
          const optTexts = [record.optionA, record.optionB, record.optionC, record.optionD].filter(
            Boolean
          );
          const options = optTexts.map((text, idx) => ({
            id: ['a', 'b', 'c', 'd'][idx],
            text,
          }));
          items.push({
            dayNumber: dayNum,
            conceptId: record.conceptId || `day-${String(dayNum).padStart(2, '0')}`,
            questionType: record.questionType || 'single_mcq',
            difficulty: record.difficulty || 'beginner',
            questionText: qText,
            codeSnippet: record.codeSnippet || undefined,
            options: options.length > 0 ? options : undefined,
            correctOptionIds: record.correctOptionIds
              ? splitCommaList(record.correctOptionIds.toLowerCase())
              : options.length > 0
                ? ['a']
                : undefined,
            acceptedTextAnswers: record.acceptedTextAnswers
              ? splitCommaList(record.acceptedTextAnswers)
              : undefined,
            explanationEnglish: exp,
            maxMarks: Number(record.maxMarks || 1),
            publicationStatus: record.publicationStatus === 'published' ? 'published' : 'draft',
          });
        }
      }
    }

    setParsedImportRows(items);
    setImportErrors(errors);
  };

  const handleConfirmImport = async () => {
    if (parsedImportRows.length === 0 || importErrors.length > 0) return;
    setImporting(true);
    try {
      const res = await adminFetch<{ importedCount: number }>(
        '/api/admin/questions/bulk-import',
        {
          method: 'POST',
          body: JSON.stringify({ questions: parsedImportRows }),
        }
      );
      setImportModalOpen(false);
      setImportRaw('');
      setParsedImportRows([]);
      onToast(`Imported ${res.importedCount} questions cleanly`);
      void load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Bulk import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Visual Question Bank &amp; Quiz Builder</h2>
            <p className="text-xs text-slate-400">
              Create, edit (auto-versioned), preview &amp; publish MCQ, True/False, Fill-Blank &amp; Coding problems
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setImportModalOpen(true);
                setParsedImportRows([]);
                setImportErrors([]);
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#080F20] px-3.5 text-xs font-semibold text-white"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#38BDF8]" /> CSV / JSON Import
            </button>
            <button
              type="button"
              onClick={() => {
                setForm(createDefaultQuestionForm(Number(filterDay || 1)));
                setEditorOpen(true);
              }}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-4 text-xs font-bold text-[#080F20]"
            >
              <Plus className="h-4 w-4" /> Add Question
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="grid gap-2 sm:grid-cols-5">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search question text or concept..."
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] pl-10 pr-3 text-xs text-white"
            />
          </div>
          <select
            value={filterDay}
            onChange={(e) => {
              setFilterDay(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="">All Days (1–100)</option>
            {Array.from({ length: 100 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                Day {String(d).padStart(2, '0')}
              </option>
            ))}
          </select>
          <select
            value={filterDifficulty}
            onChange={(e) => {
              setFilterDifficulty(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="">All Difficulties</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
          >
            <option value="">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: '', label: 'All Types' },
              { id: 'single_mcq', label: 'Single MCQ' },
              { id: 'multi_mcq', label: 'Multi MCQ' },
              { id: 'true_false', label: 'True / False' },
              { id: 'fill_blank', label: 'Fill Blank' },
              { id: 'predict_output', label: 'Predict Output' },
              { id: 'write_program', label: 'Write Program' },
            ] as const
          ).map((tp) => (
            <button
              key={tp.id || 'all'}
              type="button"
              onClick={() => {
                setFilterType(tp.id);
                setPage(1);
              }}
              className={`min-h-[36px] rounded-full px-3 text-[11px] font-semibold ${
                filterType === tp.id
                  ? 'bg-[#38BDF8] text-[#080F20]'
                  : 'border border-white/10 bg-[#080F20] text-slate-300'
              }`}
            >
              {tp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Questions List */}
      <div className="space-y-3">
        {loading && questions.length === 0 ? (
          <div className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
        ) : questions.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-8 text-center">
            <HelpCircle className="mx-auto h-8 w-8 text-[#38BDF8]" />
            <p className="mt-2 text-sm font-bold text-white">No questions match your filter</p>
          </div>
        ) : (
          questions.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-white/10 bg-[#101C30]/85 p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#3776AB]/25 px-2.5 py-0.5 text-[10px] font-bold text-[#38BDF8]">
                    Day {String(item.dayNumber).padStart(2, '0')}
                  </span>
                  <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] uppercase text-slate-300">
                    {item.questionType.replace(/_/g, ' ')}
                  </span>
                  <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] uppercase text-[#FFD343]">
                    {item.difficulty} • {item.maxMarks} mk • v{item.version}
                  </span>
                </div>
                <StatusBadge status={item.status} />
              </div>

              <p className="text-sm font-semibold text-white">{item.questionText}</p>
              {item.codeSnippet && (
                <pre className="overflow-x-auto rounded-xl border border-white/10 bg-[#080F20] p-2.5 font-mono text-[11px] text-sky-200">
                  {item.codeSnippet}
                </pre>
              )}

              <div className="flex flex-wrap gap-2 border-t border-white/10 pt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setForm(mapQuestionToForm(item));
                    setEditorOpen(true);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewQuestion(mapQuestionToForm(item))}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs font-semibold text-slate-200"
                >
                  <Eye className="h-3.5 w-3.5" /> Preview
                </button>
                {item.status === 'published' ? (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(item.id, 'draft')}
                    className="min-h-[40px] rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 text-xs font-semibold text-[#FFD343]"
                  >
                    Unpublish
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(item.id, 'published')}
                    className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 text-xs font-bold text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Publish
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDuplicate(item.id)}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-slate-300"
                >
                  <Copy className="h-3.5 w-3.5" /> Duplicate
                </button>
                {item.status !== 'archived' && (
                  <button
                    type="button"
                    onClick={() => void handleStatusChange(item.id, 'archived')}
                    className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#080F20] px-3 text-xs text-slate-400"
                  >
                    <Archive className="h-3.5 w-3.5" /> Archive
                  </button>
                )}
              </div>
            </div>
          ))
        )}

        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
        />
      </div>

      {/* Visual Question Form Modal */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveQuestion(e)}
            className="flex h-full sm:h-auto sm:max-h-[92vh] w-full max-w-2xl flex-col sm:rounded-3xl border border-white/15 bg-[#0D162C]"
          >
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <div>
                <h3 className="text-base font-bold text-white">
                  {form.id ? 'Edit Question (Auto-Versioned)' : 'Create Visual Question'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Existing past quiz attempts stay immutable when you edit a question
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              <div className="grid gap-3 sm:grid-cols-4">
                <label className="block text-xs text-slate-300">
                  Day (1–100)
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={form.dayNumber}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, dayNumber: Number(e.target.value || 1) }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>

                <label className="block text-xs text-slate-300 sm:col-span-2">
                  Question Type
                  <select
                    value={form.questionType}
                    onChange={(e) =>
                      handleTypeChange(e.target.value as AdminQuestion['questionType'])
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  >
                    <option value="single_mcq">Single Choice MCQ</option>
                    <option value="multi_mcq">Multiple Choice MCQ</option>
                    <option value="true_false">True or False</option>
                    <option value="fill_blank">Fill in the Blank</option>
                    <option value="predict_output">Code Output Prediction</option>
                    <option value="write_program">Write Python Program</option>
                    <option value="complete_code">Complete Code</option>
                    <option value="find_error">Find &amp; Fix Error</option>
                  </select>
                </label>

                <label className="block text-xs text-slate-300">
                  Difficulty
                  <select
                    value={form.difficulty}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        difficulty: e.target.value as AdminQuestion['difficulty'],
                      }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  >
                    <option value="beginner">Beginner</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs text-slate-300">
                Question Prompt *
                <textarea
                  rows={3}
                  required
                  value={form.questionText}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, questionText: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-3 text-sm text-white"
                />
              </label>

              <label className="block text-xs text-slate-300">
                Code Snippet (optional)
                <textarea
                  rows={3}
                  value={form.codeSnippet}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, codeSnippet: e.target.value }))
                  }
                  placeholder="x = 10&#10;print(type(x))"
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-3 font-mono text-xs text-sky-200"
                />
              </label>

              {isMcqType && (
                <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#38BDF8]">
                      Answer Options (tap checkbox/radio to mark correct)
                    </span>
                    {form.questionType !== 'true_false' && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            options: [
                              ...p.options,
                              { id: String.fromCharCode(97 + p.options.length), text: '' },
                            ],
                          }))
                        }
                        className="text-xs font-semibold text-[#FFD343]"
                      >
                        + Option
                      </button>
                    )}
                  </div>
                  {form.options.map((opt, idx) => {
                    const checked = form.correctOptionIds.includes(opt.id);
                    return (
                      <div key={opt.id} className="flex items-center gap-2">
                        <input
                          type={form.questionType === 'multi_mcq' ? 'checkbox' : 'radio'}
                          name="correct-opt"
                          checked={checked}
                          onChange={() =>
                            setForm((p) => ({
                              ...p,
                              correctOptionIds:
                                p.questionType === 'multi_mcq'
                                  ? checked
                                    ? p.correctOptionIds.filter((c) => c !== opt.id)
                                    : [...p.correctOptionIds, opt.id]
                                  : [opt.id],
                            }))
                          }
                          aria-label={`Mark option ${opt.id.toUpperCase()} correct`}
                          className="h-5 w-5 shrink-0"
                        />
                        <span className="w-6 text-xs font-bold uppercase text-slate-400">
                          {opt.id}
                        </span>
                        <input
                          type="text"
                          value={opt.text}
                          disabled={form.questionType === 'true_false'}
                          onChange={(e) => {
                            const next = [...form.options];
                            next[idx] = { ...opt, text: e.target.value };
                            setForm((p) => ({ ...p, options: next }));
                          }}
                          className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {form.questionType === 'fill_blank' && (
                <label className="block text-xs text-slate-300">
                  Accepted Answers (comma-separated)
                  <input
                    type="text"
                    value={form.acceptedTextAnswersText}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, acceptedTextAnswersText: e.target.value }))
                    }
                    placeholder="int, <class 'int'>"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
              )}

              {isCodingType && (
                <div className="rounded-2xl border border-white/10 bg-[#101C30]/80 p-3.5 space-y-3">
                  <label className="block text-xs text-slate-300">
                    Starter Code
                    <textarea
                      rows={3}
                      value={form.starterCode}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, starterCode: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-2.5 font-mono text-xs text-white"
                    />
                  </label>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#FFD343]">
                      Sample &amp; Hidden Test Cases
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            sampleTestCases: [
                              ...p.sampleTestCases,
                              { id: `sample-${p.sampleTestCases.length + 1}`, stdin: '', expectedOutput: '', isHidden: false, marksWeight: 1, normalizeWhitespace: true },
                            ],
                          }))
                        }
                        className="text-xs text-[#38BDF8]"
                      >
                        + Sample
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            hiddenTestCases: [
                              ...p.hiddenTestCases,
                              { id: `hidden-${p.hiddenTestCases.length + 1}`, stdin: '', expectedOutput: '', isHidden: true, marksWeight: 1, normalizeWhitespace: true },
                            ],
                          }))
                        }
                        className="text-xs text-amber-300"
                      >
                        + Hidden
                      </button>
                    </div>
                  </div>
                  {(['sampleTestCases', 'hiddenTestCases'] as const).map((groupKey) =>
                    form[groupKey].map((tc, i) => (
                      <div key={tc.id} className="grid gap-2 sm:grid-cols-3 rounded-xl border border-white/10 bg-[#080F20] p-2.5">
                        <input
                          type="text"
                          placeholder="Stdin input"
                          value={tc.stdin}
                          onChange={(e) => {
                            const copy = [...form[groupKey]];
                            copy[i] = { ...tc, stdin: e.target.value };
                            setForm((p) => ({ ...p, [groupKey]: copy }));
                          }}
                          className="min-h-[40px] rounded-lg border border-white/15 bg-[#101C30] px-2.5 text-xs text-white"
                        />
                        <input
                          type="text"
                          placeholder={`Expected (${groupKey === 'hiddenTestCases' ? 'Hidden' : 'Sample'})`}
                          value={tc.expectedOutput}
                          onChange={(e) => {
                            const copy = [...form[groupKey]];
                            copy[i] = { ...tc, expectedOutput: e.target.value };
                            setForm((p) => ({ ...p, [groupKey]: copy }));
                          }}
                          className="min-h-[40px] rounded-lg border border-white/15 bg-[#101C30] px-2.5 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setForm((p) => ({
                              ...p,
                              [groupKey]: p[groupKey].filter((_, idx) => idx !== i),
                            }))
                          }
                          className="inline-flex items-center justify-center rounded-lg border border-rose-500/30 text-xs text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}

              <label className="block text-xs text-slate-300">
                Answer Explanation *
                <textarea
                  rows={2}
                  required
                  value={form.explanationEnglish}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, explanationEnglish: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-white/15 bg-[#080F20] p-2.5 text-xs text-white"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block text-xs text-slate-300">
                  Marks
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={form.maxMarks}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, maxMarks: Number(e.target.value || 1) }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
                <label className="block text-xs text-slate-300">
                  Time Limit (sec)
                  <input
                    type="number"
                    min={10}
                    max={600}
                    value={form.estimatedSeconds}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, estimatedSeconds: Number(e.target.value || 45) }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  />
                </label>
                <label className="block text-xs text-slate-300">
                  Status
                  <select
                    value={form.publicationStatus}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        publicationStatus: e.target.value as QuestionFormState['publicationStatus'],
                      }))
                    }
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-[#080F20] px-3 text-xs text-white"
                  >
                    <option value="draft">Draft</option>
                    <option value="published">Published</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 p-4 pb-safe">
              <button
                type="button"
                onClick={() => setPreviewQuestion(form)}
                className="min-h-[44px] rounded-xl border border-white/15 px-3.5 text-xs font-semibold text-slate-200"
              >
                Preview
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 text-xs font-bold text-[#FFD343]"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={(e) => void handleSaveQuestion(e, 'published')}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#3776AB] to-[#FFD343] px-5 text-xs font-bold text-[#080F20]"
              >
                Save &amp; Publish
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CSV / JSON Import Modal */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-t-3xl sm:rounded-3xl border border-white/15 bg-[#101C30]">
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <h3 className="text-base font-bold text-white">Bulk Import Questions</h3>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setImportTab('csv');
                    validateImportInput('', 'csv');
                  }}
                  className={`min-h-[40px] rounded-xl px-4 text-xs font-bold ${
                    importTab === 'csv'
                      ? 'bg-[#38BDF8] text-[#080F20]'
                      : 'border border-white/15 text-slate-300'
                  }`}
                >
                  CSV Upload / Paste
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImportTab('json');
                    validateImportInput('', 'json');
                  }}
                  className={`min-h-[40px] rounded-xl px-4 text-xs font-bold ${
                    importTab === 'json'
                      ? 'bg-[#38BDF8] text-[#080F20]'
                      : 'border border-white/15 text-slate-300'
                  }`}
                >
                  JSON Array
                </button>
              </div>

              {importTab === 'csv' && (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-400">
                    CSV Columns: <code>dayNumber,questionType,difficulty,questionText,optionA,optionB,optionC,optionD,correctOptionIds,explanationEnglish,maxMarks,publicationStatus</code>
                  </p>
                  <label className="min-h-[44px] cursor-pointer inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#080F20] px-4 text-xs font-semibold text-white">
                    <Upload className="h-4 w-4 text-[#38BDF8]" /> Choose .csv file
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const text = await file.text();
                        validateImportInput(text, 'csv');
                      }}
                    />
                  </label>
                </div>
              )}

              <textarea
                rows={7}
                value={importRaw}
                onChange={(e) => validateImportInput(e.target.value, importTab)}
                placeholder={
                  importTab === 'csv'
                    ? 'dayNumber,questionType,difficulty,questionText,optionA,optionB,correctOptionIds,explanationEnglish\n1,single_mcq,beginner,What is Python?,Language,OS,a,Python is a high-level programming language.'
                    : '[{"dayNumber":1,"conceptId":"intro","questionType":"single_mcq","difficulty":"beginner","questionText":"...","options":[{"id":"a","text":"..."}],"correctOptionIds":["a"],"explanationEnglish":"..."}]'
                }
                className="w-full rounded-xl border border-white/15 bg-[#080F20] p-3 font-mono text-xs text-white"
              />

              {importErrors.length > 0 && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 space-y-1">
                  {importErrors.slice(0, 5).map((err, i) => (
                    <p key={i}>• {err}</p>
                  ))}
                </div>
              )}

              {parsedImportRows.length > 0 && importErrors.length === 0 && (
                <p className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                  Validated <strong>{parsedImportRows.length}</strong> question(s) ready to import!
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-white/10 p-4 pb-safe">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="min-h-[44px] rounded-xl border border-white/15 px-4 text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing || parsedImportRows.length === 0 || importErrors.length > 0}
                onClick={() => void handleConfirmImport()}
                className="min-h-[44px] rounded-xl bg-[#FFD343] px-5 text-xs font-bold text-[#080F20] disabled:opacity-50"
              >
                {importing ? 'Importing...' : `Import ${parsedImportRows.length} Questions`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Question Preview Modal */}
      {previewQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewQuestion(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border border-[#38BDF8]/30 bg-[#0A1128] p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase text-[#38BDF8]">
                Student Quiz Preview • Day {previewQuestion.dayNumber}
              </span>
              <button
                type="button"
                onClick={() => setPreviewQuestion(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <p className="text-sm font-bold text-white">{previewQuestion.questionText}</p>
            {previewQuestion.codeSnippet && (
              <pre className="rounded-xl bg-[#050914] p-3 font-mono text-xs text-sky-200">
                {previewQuestion.codeSnippet}
              </pre>
            )}
            <div className="space-y-2">
              {previewQuestion.options.map((opt) => (
                <div
                  key={opt.id}
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    previewQuestion.correctOptionIds.includes(opt.id)
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/10 bg-white/5 text-slate-300'
                  }`}
                >
                  <strong className="uppercase">{opt.id}.</strong> {opt.text}
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-400">
              <strong className="text-[#FFD343]">Explanation:</strong>{' '}
              {previewQuestion.explanationEnglish}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
