import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Copy, Eye, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerQuestionsApi } from '../../../api/examinerQuestionsApi';
import { Difficulty, QuestionType, QuestionTypeLabels } from '../../../utils/constants';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { Drawer } from '../../../components/ui/Drawer';
import { ErrorState } from '../../../components/ui/ErrorState';
import { Input } from '../../../components/ui/Input';
import { RadioCard } from '../../../components/ui/RadioCard';
import { SafeInlineCode } from '../../../components/ui/SafeInlineCode';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Textarea } from '../../../components/ui/Textarea';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function QuestionEditorDrawer({
  open,
  questionId,
  categories = [],
  onCategoryCreated,
  onClose,
  onSaved,
}) {
  const isCreate = !questionId;

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [canEdit, setCanEdit] = useState(true);
  const [rowVersion, setRowVersion] = useState(null);

  const [type, setType] = useState(QuestionType.SingleChoice);
  const [text, setText] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [difficulty, setDifficulty] = useState(Difficulty.Medium);
  const [marks, setMarks] = useState('2');
  const [options, setOptions] = useState([
    { text: '', isCorrect: true },
    { text: '', isCorrect: false },
  ]);
  const [modelAnswer, setModelAnswer] = useState('');

  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setServerError('');
    setIsDirty(false);
    setPreviewOpen(false);
    if (isCreate) {
      setLoading(false);
      setLoadError(null);
      setCanEdit(true);
      setType(QuestionType.SingleChoice);
      setText('');
      setCategoryId(categories[0]?.id || '');
      setDifficulty(Difficulty.Medium);
      setMarks('2');
      setOptions([
        { text: '', isCorrect: true },
        { text: '', isCorrect: false },
      ]);
      setModelAnswer('');
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    examinerQuestionsApi
      .getQuestion(questionId, { signal: controller.signal })
      .then((q) => {
        if (controller.signal.aborted) return;
        setType(q.type);
        setText(q.text);
        setCategoryId(q.categoryId || categories[0]?.id || '');
        setDifficulty(q.difficulty);
        setMarks(String(q.marks));
        setOptions(
          q.options?.length
            ? q.options.map((o) => ({ id: o.id, text: o.text, isCorrect: o.isCorrect }))
            : [
                { text: '', isCorrect: true },
                { text: '', isCorrect: false },
              ]
        );
        setModelAnswer(q.modelAnswer || '');
        setCanEdit(q.canEdit !== false);
        setRowVersion(q.rowVersion || null);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setLoadError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [open, questionId, isCreate, categories]);

  const isWritten = type === QuestionType.Written;
  const correctCount = options.filter((o) => o.isCorrect).length;
  const optionsTextValid = isWritten || options.every((o) => o.text.trim().length >= 1);
  const optionsCountValid = isWritten || (options.length >= 2 && options.length <= 6);
  const correctValid =
    isWritten ||
    (type === QuestionType.SingleChoice ? correctCount === 1 : correctCount >= 1);
  const marksNum = Number(marks);
  const marksValid =
    !Number.isNaN(marksNum) &&
    marksNum >= 0.5 &&
    marksNum <= 100 &&
    Math.round(marksNum * 2) === marksNum * 2;
  const textValid = text.trim().length >= 5 && text.trim().length <= 2000;

  const isFormValid =
    canEdit &&
    textValid &&
    Boolean(categoryId) &&
    marksValid &&
    optionsCountValid &&
    optionsTextValid &&
    correctValid;

  const handleOptionCorrectToggle = (idx) => {
    setIsDirty(true);
    setOptions((prev) =>
      prev.map((opt, i) => {
        if (type === QuestionType.SingleChoice) {
          return { ...opt, isCorrect: i === idx };
        }
        return i === idx ? { ...opt, isCorrect: !opt.isCorrect } : opt;
      })
    );
  };

  const handleCreateCategory = async () => {
    if (!newCatName.trim() || creatingCat) return;
    setCreatingCat(true);
    try {
      const cat = await examinerQuestionsApi.createCategory({ name: newCatName.trim() });
      onCategoryCreated?.(cat);
      setCategoryId(cat.id);
      setNewCatName('');
      setNewCatOpen(false);
      setIsDirty(true);
      toast.success('Category added');
    } catch (err) {
      toast.error(err?.message || 'Could not create category');
    } finally {
      setCreatingCat(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isFormValid || saving) return;
    setSaving(true);
    setServerError('');
    try {
      const payload = {
        type,
        text: text.trim(),
        categoryId,
        difficulty,
        marks: marksNum,
        options: isWritten ? [] : options.map((o) => ({ id: o.id, text: o.text.trim(), isCorrect: o.isCorrect })),
        modelAnswer: isWritten ? modelAnswer.trim() : '',
        ...(isCreate ? {} : { rowVersion }),
      };
      if (isCreate) {
        await examinerQuestionsApi.createQuestion(payload);
        toast.success('Question added to bank');
      } else {
        await examinerQuestionsApi.updateQuestion(questionId, payload);
        toast.success('Question updated');
      }
      setIsDirty(false);
      onSaved?.();
      onClose();
    } catch (err) {
      setServerError(err?.message || 'Could not save question.');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!questionId) return;
    try {
      await examinerQuestionsApi.duplicateQuestion(questionId);
      toast.success('Question duplicated');
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Failed to duplicate');
    }
  };

  const attemptClose = () => {
    if (isDirty) setConfirmDiscardOpen(true);
    else onClose();
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={attemptClose}
        title={isCreate ? 'Add Question' : `Edit Question ${questionId}`}
        width={previewOpen ? 'w-[920px]' : 'w-[560px]'}
      >
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-40 w-full" />
          </div>
        ) : loadError ? (
          <ErrorState message={loadError.message} onRetry={onClose} />
        ) : (
          <div className={previewOpen ? 'grid grid-cols-12 gap-6' : ''}>
            {/* Collapsible Candidate Preview */}
            {previewOpen && (
              <div className="col-span-5 bg-surface-container-low rounded-xl border border-border-subtle p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <Badge variant="primary">Candidate preview</Badge>
                  <span className="font-mono text-xs font-semibold">{marksNum || 0} pts</span>
                </div>
                <div className="exam-prose text-on-surface">
                  <SafeInlineCode text={text || 'Question prompt preview...'} />
                </div>
                {!isWritten ? (
                  <div className="space-y-2">
                    {options.map((opt, idx) => (
                      <RadioCard
                        key={idx}
                        multiple={type === QuestionType.MultiSelect}
                        selected={false}
                        prefix={LETTERS[idx]}
                        label={<SafeInlineCode text={opt.text || `Option ${LETTERS[idx]}`} />}
                        onClick={() => {}}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg border border-border-subtle bg-surface-container-lowest p-3 text-xs text-unanswered">
                    Candidate written response area...
                  </div>
                )}
              </div>
            )}

            <form
              onSubmit={handleSave}
              className={`space-y-4 ${previewOpen ? 'col-span-7' : ''}`}
            >
              {!canEdit && (
                <div className="rounded-lg bg-review-bg border border-review-border p-3 flex items-center justify-between gap-3 text-xs text-review">
                  <span>Created by another examiner. Duplicate to edit your own copy.</span>
                  <Button size="sm" variant="secondary" onClick={handleDuplicate}>
                    <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                    Duplicate
                  </Button>
                </div>
              )}

              {serverError && (
                <div
                  role="alert"
                  className="rounded-lg bg-danger-bg border border-danger-border p-3 flex items-center justify-between gap-2 text-xs text-danger"
                >
                  <span>{serverError}</span>
                  {!isCreate && (
                    <Button size="sm" variant="secondary" onClick={handleDuplicate}>
                      Duplicate
                    </Button>
                  )}
                </div>
              )}

              {/* Question Type */}
              <div>
                <span className="text-sm font-medium text-on-surface block mb-1.5">
                  Question type
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {Object.values(QuestionType).map((qt) => (
                    <button
                      key={qt}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        setType(qt);
                        setIsDirty(true);
                      }}
                      className={`py-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors disabled:opacity-60 ${
                        type === qt
                          ? 'bg-primary-tint text-primary border-primary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface border-border-subtle hover:bg-surface-container-low'
                      }`}
                    >
                      {QuestionTypeLabels[qt]}
                    </button>
                  ))}
                </div>
              </div>

              <Textarea
                label="Question text"
                hint="Supports inline `code` spans. 5–2000 characters."
                rows={4}
                maxLength={2000}
                value={text}
                disabled={!canEdit}
                onChange={(e) => {
                  setText(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Enter the question stem..."
              />

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="q-cat" className="text-sm font-medium text-on-surface">
                      Category
                    </label>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setNewCatOpen((v) => !v)}
                        className="text-xs font-medium text-primary hover:underline cursor-pointer"
                      >
                        + New category
                      </button>
                    )}
                  </div>
                  <Select
                    id="q-cat"
                    value={categoryId}
                    disabled={!canEdit}
                    onChange={(e) => {
                      setCategoryId(e.target.value);
                      setIsDirty(true);
                    }}
                    options={categories.map((c) => ({ value: c.id, label: c.name }))}
                  />
                  {newCatOpen && (
                    <div className="flex gap-2 pt-1">
                      <Input
                        placeholder="Category name"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                      />
                      <Button
                        size="sm"
                        onClick={handleCreateCategory}
                        loading={creatingCat}
                        disabled={!newCatName.trim()}
                      >
                        Add
                      </Button>
                    </div>
                  )}
                </div>

                <Input
                  label="Default marks"
                  type="number"
                  min={0.5}
                  max={100}
                  step={0.5}
                  value={marks}
                  disabled={!canEdit}
                  onChange={(e) => {
                    setMarks(e.target.value);
                    setIsDirty(true);
                  }}
                />
              </div>

              {/* Difficulty */}
              <div>
                <span className="text-sm font-medium text-on-surface block mb-1.5">Difficulty</span>
                <div className="grid grid-cols-3 gap-2">
                  {Object.values(Difficulty).map((d) => (
                    <button
                      key={d}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => {
                        setDifficulty(d);
                        setIsDirty(true);
                      }}
                      className={`py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors disabled:opacity-60 ${
                        difficulty === d
                          ? 'bg-primary-tint text-primary border-primary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface border-border-subtle hover:bg-surface-container-low'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Objective Options or Written Rubric */}
              {!isWritten ? (
                <div className="space-y-3 pt-2 border-t border-border-subtle">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-on-surface">Options (2–6)</span>
                    {canEdit && options.length < 6 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setOptions((p) => [...p, { text: '', isCorrect: false }]);
                          setIsDirty(true);
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                        Add option
                      </Button>
                    )}
                  </div>

                  <div
                    className={`rounded-lg px-3 py-2 border text-xs flex items-center gap-2 ${
                      correctValid
                        ? 'bg-answered-bg border-answered-border text-answered'
                        : 'bg-review-bg border-review-border text-review'
                    }`}
                  >
                    {correctValid ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                        <span>Ready</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                        <span>
                          {type === QuestionType.SingleChoice
                            ? 'Single choice needs exactly 1 correct option'
                            : 'Multiple select needs at least 1 correct option'}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="space-y-2">
                    {options.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type={type === QuestionType.SingleChoice ? 'radio' : 'checkbox'}
                          name="correct-option"
                          checked={opt.isCorrect}
                          disabled={!canEdit}
                          onChange={() => handleOptionCorrectToggle(idx)}
                          aria-label={`Mark option ${LETTERS[idx]} correct`}
                          className="accent-primary w-4 h-4 shrink-0"
                        />
                        <span className="font-mono text-xs font-semibold text-on-surface-variant w-5">
                          {LETTERS[idx]}
                        </span>
                        <input
                          type="text"
                          value={opt.text}
                          maxLength={1000}
                          disabled={!canEdit}
                          onChange={(e) => {
                            const val = e.target.value;
                            setOptions((prev) =>
                              prev.map((o, i) => (i === idx ? { ...o, text: val } : o))
                            );
                            setIsDirty(true);
                          }}
                          placeholder={`Option ${LETTERS[idx]}`}
                          className="flex-1 rounded-lg bg-surface-container-lowest border border-border-subtle px-3 py-1.5 text-sm text-on-surface focus:outline-none focus:border-primary"
                        />
                        {canEdit && options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              setOptions((prev) => prev.filter((_, i) => i !== idx));
                              setIsDirty(true);
                            }}
                            aria-label={`Remove option ${LETTERS[idx]}`}
                            className="p-1.5 rounded-lg text-danger hover:bg-danger-bg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 pt-2 border-t border-border-subtle">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-on-surface">
                      Model answer / rubric
                    </span>
                    <Badge variant="unvisited">Not shown to candidates</Badge>
                  </div>
                  <Textarea
                    rows={4}
                    maxLength={4000}
                    value={modelAnswer}
                    disabled={!canEdit}
                    onChange={(e) => {
                      setModelAnswer(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="Key points and marking breakdown for graders..."
                  />
                </div>
              )}

              <div className="pt-4 border-t border-border-subtle flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setPreviewOpen((p) => !p)}
                >
                  <Eye className="w-4 h-4" strokeWidth={1.5} />
                  {previewOpen ? 'Hide preview' : 'Preview'}
                </Button>

                <div className="flex items-center gap-2">
                  <Button type="button" variant="ghost" onClick={attemptClose}>
                    Cancel
                  </Button>
                  {canEdit && (
                    <Button type="submit" loading={saving} disabled={!isFormValid}>
                      Save to question bank
                    </Button>
                  )}
                </div>
              </div>
            </form>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          setIsDirty(false);
          onClose();
        }}
        title="Discard unsaved changes?"
        message="You have unsaved edits to this question. Leaving now will discard them."
        confirmLabel="Discard"
        cancelLabel="Stay"
        variant="danger"
      />
    </>
  );
}
