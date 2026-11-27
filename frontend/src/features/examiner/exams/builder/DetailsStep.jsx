import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Lock, Unlock } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerExamsApi } from '../../../../api/examinerExamsApi';
import {
  DisputeWindowHoursOptions,
  ExamStatus,
  MultiSelectScoring,
  MultiSelectScoringLabels,
} from '../../../../utils/constants';
import {
  formatMarks,
  fromPKTDateTimeLocal,
  toPKTDateTimeLocal,
} from '../../../../utils/formatters';
import { Button } from '../../../../components/ui/Button';
import { Card } from '../../../../components/ui/Card';
import { Input } from '../../../../components/ui/Input';
import { RadioCard } from '../../../../components/ui/RadioCard';
import { Select } from '../../../../components/ui/Select';
import { Switch } from '../../../../components/ui/Switch';
import { Textarea } from '../../../../components/ui/Textarea';
import { useExamDraft } from './ExamDraftContext';

export function DetailsStep() {
  const navigate = useNavigate();
  const { exam, setExam, setIsDirty, isSaving, setIsSaving, markSaved } = useExamDraft();

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [totalMarks, setTotalMarks] = useState('20');
  const [passPercentage, setPassPercentage] = useState('50');
  const [multiSelectScoring, setMultiSelectScoring] = useState(
    MultiSelectScoring.PartialWithPenalty
  );
  const [disputeWindowHours, setDisputeWindowHours] = useState('48');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);

  useEffect(() => {
    if (!exam) return;
    setTitle(exam.title || '');
    setInstructions(exam.instructions || '');
    setStartLocal(toPKTDateTimeLocal(exam.startAt));
    setEndLocal(toPKTDateTimeLocal(exam.endAt));
    setDurationMinutes(String(exam.durationMinutes || 60));
    setTotalMarks(String(exam.totalMarks || 20));
    setPassPercentage(String(exam.passPercentage || 50));
    setMultiSelectScoring(exam.multiSelectScoring || MultiSelectScoring.PartialWithPenalty);
    setDisputeWindowHours(String(exam.disputeWindowHours || 48));
    setShuffleQuestions(!!exam.shuffleQuestions);
    setShuffleOptions(!!exam.shuffleOptions);
    setIsDirty(false);
  }, [exam, setIsDirty]);

  const startIso = fromPKTDateTimeLocal(startLocal);
  const endIso = fromPKTDateTimeLocal(endLocal);
  const windowMinutes =
    startIso && endIso ? Math.floor((Date.parse(endIso) - Date.parse(startIso)) / 60000) : 0;
  const durNum = Number(durationMinutes) || 0;
  const marksNum = Number(totalMarks) || 0;
  const passNum = Number(passPercentage) || 0;

  const scheduleValid = Boolean(startIso && endIso && Date.parse(endIso) > Date.parse(startIso));
  const durationFits = durNum > 0 && windowMinutes >= durNum;
  const marksValid = marksNum >= 0.5 && Math.round(marksNum * 2) === marksNum * 2;
  const passValid = passNum >= 1 && passNum <= 100;
  const formValid =
    title.trim().length >= 3 &&
    title.trim().length <= 200 &&
    instructions.trim().length >= 1 &&
    scheduleValid &&
    durationFits &&
    marksValid &&
    passValid;

  const isLocked = exam?.locked || (exam?.isPublished && exam?.status === ExamStatus.Upcoming);

  const handleSave = useCallback(
    async (goNext = false) => {
      if (!formValid || isSaving || isLocked) return;
      setIsSaving(true);
      try {
        const updated = await examinerExamsApi.updateExam(exam.examId, {
          title: title.trim(),
          instructions: instructions.trim(),
          startAt: startIso,
          endAt: endIso,
          durationMinutes: durNum,
          totalMarks: marksNum,
          passPercentage: passNum,
          multiSelectScoring,
          disputeWindowHours: Number(disputeWindowHours),
          shuffleQuestions,
          shuffleOptions,
          rowVersion: exam.rowVersion,
        });
        setExam(updated);
        markSaved();
        toast.success('Exam details saved');
        if (goNext) {
          navigate(`/examiner/exams/${exam.examId}/builder/questions`);
        }
      } catch (err) {
        toast.error(err?.message || 'Could not save details');
      } finally {
        setIsSaving(false);
      }
    },
    [
      formValid,
      isSaving,
      isLocked,
      setIsSaving,
      exam?.examId,
      title,
      instructions,
      startIso,
      endIso,
      durNum,
      marksNum,
      passNum,
      multiSelectScoring,
      disputeWindowHours,
      shuffleQuestions,
      shuffleOptions,
      setExam,
      markSaved,
      navigate,
    ]
  );

  // Ctrl/Cmd + S shortcut
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSave]);

  const handleUnpublish = async () => {
    if (unpublishing) return;
    setUnpublishing(true);
    try {
      const updated = await examinerExamsApi.unpublishExam(exam.examId);
      setExam(updated);
      toast.success('Exam unpublished for editing');
    } catch (err) {
      toast.error(err?.message || 'Cannot unpublish exam');
    } finally {
      setUnpublishing(false);
    }
  };

  const markChange = (setter) => (val) => {
    setter(val);
    setIsDirty(true);
  };

  const passMarksComputed = (marksNum * passNum) / 100;

  return (
    <div className="space-y-6">
      {exam?.locked && (
        <div className="rounded-xl bg-info-bg border border-info-border p-4 flex items-center gap-3 text-sm text-info">
          <Lock className="w-5 h-5 shrink-0" strokeWidth={1.5} />
          <span>
            Locked because candidates have started this exam. Use Live Monitor to broadcast announcements or grant extra time.
          </span>
        </div>
      )}

      {!exam?.locked && exam?.isPublished && exam?.status === ExamStatus.Upcoming && (
        <div className="rounded-xl bg-review-bg border border-review-border p-4 flex items-center justify-between gap-4 text-sm text-review">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 shrink-0" strokeWidth={1.5} />
            <span>This exam is published and scheduled. Unpublish to edit configuration.</span>
          </div>
          <Button size="sm" variant="secondary" onClick={handleUnpublish} loading={unpublishing}>
            <Unlock className="w-4 h-4" strokeWidth={1.5} />
            Unpublish to edit
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 cols */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-on-surface">General</h2>
            <Input
              label="Exam title"
              value={title}
              disabled={isLocked}
              onChange={(e) => markChange(setTitle)(e.target.value)}
              hint="3–200 characters"
            />
            <Textarea
              label="Candidate instructions"
              hint="Shown to candidates in the lobby before they start"
              rows={5}
              maxLength={4000}
              value={instructions}
              disabled={isLocked}
              onChange={(e) => markChange(setInstructions)(e.target.value)}
            />
            {instructions.trim() && (
              <div className="bg-surface-container-low rounded-lg p-3.5 space-y-1.5 text-xs">
                <div className="font-semibold text-on-surface-variant">Lobby preview</div>
                <ol className="list-decimal list-inside space-y-1 text-on-surface">
                  {instructions
                    .split('\n')
                    .map((l) => l.trim().replace(/^\d+\.\s*/, ''))
                    .filter(Boolean)
                    .map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                </ol>
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-on-surface">Schedule (PKT)</h2>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Start date & time"
                type="datetime-local"
                value={startLocal}
                disabled={isLocked}
                onChange={(e) => markChange(setStartLocal)(e.target.value)}
              />
              <Input
                label="End date & time"
                type="datetime-local"
                value={endLocal}
                disabled={isLocked}
                onChange={(e) => markChange(setEndLocal)(e.target.value)}
              />
            </div>

            <div className="flex items-end gap-4">
              <div className="w-48">
                <Input
                  label="Duration (minutes)"
                  type="number"
                  min={1}
                  value={durationMinutes}
                  disabled={isLocked}
                  onChange={(e) => markChange(setDurationMinutes)(e.target.value)}
                />
              </div>
              <div className="pb-2.5 font-mono text-xs text-on-surface-variant">
                {durNum * 60} seconds · Available window: {Math.max(0, windowMinutes)} min
              </div>
            </div>

            {!scheduleValid && (
              <div className="rounded-lg bg-danger-bg border border-danger-border p-3 flex items-center gap-2 text-xs text-danger">
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span>End time must be after start time.</span>
              </div>
            )}

            {scheduleValid && !durationFits && (
              <div className="rounded-lg bg-danger-bg border border-danger-border p-3 flex items-center gap-2 text-xs text-danger">
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span>
                  Duration ({durNum} min) is longer than the window ({windowMinutes} min).
                </span>
              </div>
            )}
          </Card>
        </div>

        {/* Right 5 cols */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-on-surface">Assessment weights</h2>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Total marks"
                type="number"
                min={0.5}
                step={0.5}
                value={totalMarks}
                disabled={isLocked}
                onChange={(e) => markChange(setTotalMarks)(e.target.value)}
              />
              <Input
                label="Pass percentage (%)"
                type="number"
                min={1}
                max={100}
                value={passPercentage}
                disabled={isLocked}
                onChange={(e) => markChange(setPassPercentage)(e.target.value)}
                hint={`(${formatMarks(passMarksComputed)} marks)`}
              />
            </div>

            <div className="space-y-2 pt-2">
              <span className="text-sm font-medium text-on-surface block">
                Multi-select scoring
              </span>
              <RadioCard
                selected={multiSelectScoring === MultiSelectScoring.PartialWithPenalty}
                disabled={isLocked}
                label={MultiSelectScoringLabels.PartialWithPenalty}
                onClick={() => markChange(setMultiSelectScoring)(MultiSelectScoring.PartialWithPenalty)}
              />
              <RadioCard
                selected={multiSelectScoring === MultiSelectScoring.AllOrNothing}
                disabled={isLocked}
                label={MultiSelectScoringLabels.AllOrNothing}
                onClick={() => markChange(setMultiSelectScoring)(MultiSelectScoring.AllOrNothing)}
              />
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-on-surface">Post-exam & Delivery</h2>
            <Select
              label="Dispute window"
              value={disputeWindowHours}
              disabled={isLocked}
              onChange={(e) => markChange(setDisputeWindowHours)(e.target.value)}
              options={DisputeWindowHoursOptions.map((h) => ({
                value: String(h),
                label: `${h} hours after results published`,
              }))}
            />

            <div className="space-y-3 pt-2 border-t border-border-subtle">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-on-surface">Shuffle question order</div>
                  <div className="text-xs text-on-surface-variant">
                    Each candidate receives a deterministic random order.
                  </div>
                </div>
                <Switch
                  checked={shuffleQuestions}
                  disabled={isLocked}
                  onChange={(v) => markChange(setShuffleQuestions)(v)}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-on-surface">Shuffle option order</div>
                  <div className="text-xs text-on-surface-variant">
                    Randomizes MCQ options per candidate attempt.
                  </div>
                </div>
                <Switch
                  checked={shuffleOptions}
                  disabled={isLocked}
                  onChange={(v) => markChange(setShuffleOptions)(v)}
                />
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Sticky Footer Bar */}
      {!isLocked && (
        <div className="fixed bottom-0 left-0 lg:left-[248px] right-0 bg-surface-container-lowest border-t border-border-subtle px-4 lg:px-8 py-3.5 flex items-center justify-between z-30">
          <Button
            variant="ghost"
            onClick={() => navigate('/examiner/exams')}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              loading={isSaving}
              disabled={!formValid}
              onClick={() => handleSave(false)}
            >
              Save draft
            </Button>
            <Button
              variant="primary"
              loading={isSaving}
              disabled={!formValid}
              onClick={() => handleSave(true)}
            >
              Save & continue
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
