import React, { useState } from 'react';
import { Outlet, useParams } from 'react-router-dom';
import { History } from 'lucide-react';
import { examinerExamsApi } from '../../../../api/examinerExamsApi';
import { formatPKTDateTime } from '../../../../utils/formatters';
import { AppShell } from '../../../../components/layout/AppShell';
import { Badge } from '../../../../components/ui/Badge';
import { Drawer } from '../../../../components/ui/Drawer';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { ErrorState } from '../../../../components/ui/ErrorState';
import { Skeleton } from '../../../../components/ui/Skeleton';
import { ExamHeader } from '../../../../components/examiner/ExamHeader';
import { ExamStepper } from '../../../../components/examiner/ExamStepper';
import { ExamDraftProvider, useExamDraft } from './ExamDraftContext';

function BuilderShell({ currentStep }) {
  const { examId } = useParams();
  const {
    exam,
    loading,
    error,
    reloadExam,
    validity,
    label,
    isDirty,
    previewAsCandidate,
    previewLoading,
  } = useExamDraft();

  const [auditOpen, setAuditOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const openActivity = async () => {
    setAuditOpen(true);
    setAuditLoading(true);
    try {
      const res = await examinerExamsApi.getAudit(examId);
      setAuditLogs(res.items || []);
    } catch {
      setAuditLogs([]);
    } finally {
      setAuditLoading(false);
    }
  };

  const stepLabels = {
    details: 'Details',
    questions: 'Questions',
    candidates: 'Candidates',
    review: 'Review & Publish',
  };

  return (
    <AppShell
      breadcrumbs={[
        { label: 'Exams', to: '/examiner/exams' },
        { label: exam?.title || 'Exam Builder' },
        { label: stepLabels[currentStep] || 'Builder' },
      ]}
    >
      <div className="space-y-6 pb-20">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="h-80 w-full" />
          </div>
        ) : error ? (
          <ErrorState message={error.message || 'Exam not found.'} onRetry={reloadExam} />
        ) : exam ? (
          <>
            <ExamHeader
              title={exam.title}
              status={exam.status}
              saveLabel={label}
              isDirty={isDirty}
              onOpenActivity={openActivity}
              onPreviewSandbox={previewAsCandidate}
              previewLoading={previewLoading}
            />

            <ExamStepper examId={examId} currentStep={currentStep} validity={validity} />

            <Outlet />
          </>
        ) : null}
      </div>

      <Drawer
        open={auditOpen}
        onClose={() => setAuditOpen(false)}
        title="Exam Activity Log"
        subtitle={exam?.title}
        width="w-[440px]"
      >
        {auditLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : auditLogs.length === 0 ? (
          <EmptyState icon={History} title="No activity recorded yet" />
        ) : (
          <div className="divide-y divide-border-subtle">
            {auditLogs.map((a) => (
              <div key={a.id} className="py-3 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <Badge variant="info">{a.action}</Badge>
                  <span className="font-mono text-on-surface-variant">
                    {formatPKTDateTime(a.at)}
                  </span>
                </div>
                <p className="text-sm text-on-surface">{a.details}</p>
              </div>
            ))}
          </div>
        )}
      </Drawer>
    </AppShell>
  );
}

export function ExamBuilderLayout({ currentStep }) {
  const { examId } = useParams();
  return (
    <ExamDraftProvider examId={examId}>
      <BuilderShell currentStep={currentStep} />
    </ExamDraftProvider>
  );
}
