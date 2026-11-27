import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileQuestion, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerExamsApi } from '../../../../api/examinerExamsApi';
import { examinerQuestionsApi } from '../../../../api/examinerQuestionsApi';
import { useDebouncedValue } from '../../../../hooks/useDebouncedValue';
import { Difficulty, QuestionType, QuestionTypeLabels } from '../../../../utils/constants';
import { formatMarks } from '../../../../utils/formatters';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Card } from '../../../../components/ui/Card';
import { ChipFilter } from '../../../../components/ui/ChipFilter';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Input } from '../../../../components/ui/Input';
import { Select } from '../../../../components/ui/Select';
import { Skeleton } from '../../../../components/ui/Skeleton';
import { AssignedQuestionRow } from '../../../../components/examiner/AssignedQuestionRow';
import { QuestionPickerCard } from '../../../../components/examiner/QuestionPickerCard';
import { ValidationBar } from '../../../../components/examiner/ValidationBar';
import { useExamDraft } from './ExamDraftContext';

export function QuestionsStep() {
  const navigate = useNavigate();
  const { exam, setExam, setIsDirty, isSaving, setIsSaving, markSaved } = useExamDraft();

  const [assigned, setAssigned] = useState([]);
  const [dragIdx, setDragIdx] = useState(null);

  const [categories, setCategories] = useState([]);
  const [bankSearch, setBankSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [type, setType] = useState('');
  const [bankItems, setBankItems] = useState([]);
  const [bankLoading, setBankLoading] = useState(true);

  const debouncedSearch = useDebouncedValue(bankSearch, 300);

  useEffect(() => {
    if (exam) {
      setAssigned(exam.questions || []);
      setIsDirty(false);
    }
  }, [exam, setIsDirty]);

  useEffect(() => {
    examinerQuestionsApi
      .getCategories()
      .then((res) => setCategories(res || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setBankLoading(true);
    examinerQuestionsApi
      .getQuestions(
        { search: debouncedSearch, categoryId, difficulty, type, pageSize: 30 },
        { signal: controller.signal }
      )
      .then((res) => {
        if (!controller.signal.aborted) setBankItems(res.items || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setBankLoading(false);
      });
    return () => controller.abort();
  }, [debouncedSearch, categoryId, difficulty, type]);

  const isLocked = exam?.locked || exam?.isPublished;
  const assignedIds = new Set(assigned.map((a) => a.questionId));
  const assignedMarks = assigned.reduce((s, a) => s + Number(a.marks || 0), 0);

  const handleAdd = (q) => {
    if (assignedIds.has(q.id) || isLocked) return;
    setAssigned((prev) => [
      ...prev,
      {
        questionId: q.id,
        order: prev.length + 1,
        type: q.type,
        text: q.text,
        difficulty: q.difficulty,
        category: q.category,
        marks: Number(q.marks),
      },
    ]);
    setIsDirty(true);
  };

  const moveItem = (from, to) => {
    if (to < 0 || to >= assigned.length || isLocked) return;
    setAssigned((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setIsDirty(true);
  };

  const handleSave = async (goNext = false) => {
    if (isSaving || isLocked) return;
    setIsSaving(true);
    try {
      const updated = await examinerExamsApi.updateExamQuestions(exam.examId, {
        items: assigned.map((a) => ({ questionId: a.questionId, marks: Number(a.marks) })),
        rowVersion: exam.rowVersion,
      });
      setExam(updated);
      markSaved();
      toast.success('Exam questions saved');
      if (goNext) {
        navigate(`/examiner/exams/${exam.examId}/builder/candidates`);
      }
    } catch (err) {
      toast.error(err?.message || 'Could not save questions');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 6 cols: Question Bank Picker */}
        <Card className="lg:col-span-6 space-y-4">
          <h2 className="text-base font-semibold text-on-surface">Question bank</h2>

          <Input
            aria-label="Search question bank"
            placeholder="Search questions..."
            value={bankSearch}
            onChange={(e) => setBankSearch(e.target.value)}
            rightElement={
              <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
            }
          />

          <ChipFilter
            value={categoryId}
            onChange={setCategoryId}
            options={[
              { value: '', label: 'All' },
              ...categories.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />

          <div className="grid grid-cols-2 gap-3">
            <Select
              aria-label="Difficulty filter"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              options={[
                { value: '', label: 'All difficulties' },
                { value: Difficulty.Easy, label: 'Easy' },
                { value: Difficulty.Medium, label: 'Medium' },
                { value: Difficulty.Hard, label: 'Hard' },
              ]}
            />
            <Select
              aria-label="Type filter"
              value={type}
              onChange={(e) => setType(e.target.value)}
              options={[
                { value: '', label: 'All types' },
                { value: QuestionType.SingleChoice, label: QuestionTypeLabels.SingleChoice },
                { value: QuestionType.MultiSelect, label: QuestionTypeLabels.MultiSelect },
                { value: QuestionType.Written, label: QuestionTypeLabels.Written },
              ]}
            />
          </div>

          <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
            {bankLoading ? (
              <>
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-28 w-full" />
              </>
            ) : bankItems.length === 0 ? (
              <EmptyState icon={FileQuestion} title="No matching questions" />
            ) : (
              bankItems.map((q) => (
                <QuestionPickerCard
                  key={q.id}
                  question={q}
                  isAdded={assignedIds.has(q.id)}
                  disabled={isLocked}
                  onAdd={handleAdd}
                />
              ))
            )}
          </div>
        </Card>

        {/* Right 6 cols: Assigned Questions */}
        <Card className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-on-surface">
              Assigned questions ({assigned.length})
            </h2>
            <Badge variant="primary" className="font-mono font-semibold">
              {formatMarks(assignedMarks)} / {formatMarks(exam?.totalMarks)} marks
            </Badge>
          </div>

          {assigned.length === 0 ? (
            <EmptyState
              icon={FileQuestion}
              title="No questions assigned yet"
              description="Select questions from the Question Bank on the left to build this paper."
            />
          ) : (
            <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
              {assigned.map((item, idx) => (
                <AssignedQuestionRow
                  key={item.questionId}
                  item={item}
                  index={idx}
                  total={assigned.length}
                  locked={isLocked}
                  onMarksChange={(val) => {
                    setAssigned((prev) =>
                      prev.map((a, i) => (i === idx ? { ...a, marks: val } : a))
                    );
                    setIsDirty(true);
                  }}
                  onMoveUp={() => moveItem(idx, idx - 1)}
                  onMoveDown={() => moveItem(idx, idx + 1)}
                  onRemove={() => {
                    setAssigned((prev) => prev.filter((_, i) => i !== idx));
                    setIsDirty(true);
                  }}
                  onDragStart={() => setDragIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIdx !== null && dragIdx !== idx) {
                      moveItem(dragIdx, idx);
                    }
                    setDragIdx(null);
                  }}
                />
              ))}
            </div>
          )}

          {!isLocked && (
            <div className="pt-2 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => handleSave(false)} loading={isSaving}>
                Save draft
              </Button>
            </div>
          )}
        </Card>
      </div>

      <ValidationBar
        assignedMarks={assignedMarks}
        totalMarks={exam?.totalMarks || 0}
        disabled={isSaving}
        onContinue={() =>
          isLocked
            ? navigate(`/examiner/exams/${exam.examId}/builder/candidates`)
            : handleSave(true)
        }
      />
    </div>
  );
}
