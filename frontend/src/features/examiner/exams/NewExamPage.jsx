import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { examinerExamsApi } from '../../../api/examinerExamsApi';
import { AppShell } from '../../../components/layout/AppShell';
import { Skeleton } from '../../../components/ui/Skeleton';

export function NewExamPage() {
  const navigate = useNavigate();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    examinerExamsApi
      .createExam({ title: 'Untitled Draft Exam' })
      .then(({ examId }) => {
        navigate(`/examiner/exams/${examId}/builder/details`, { replace: true });
      })
      .catch((err) => {
        toast.error(err?.message || 'Could not create draft exam');
        navigate('/examiner/exams', { replace: true });
      });
  }, [navigate]);

  return (
    <AppShell breadcrumbs={[{ label: 'Exams', to: '/examiner/exams' }, { label: 'New Exam' }]}>
      <div className="space-y-4">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    </AppShell>
  );
}
