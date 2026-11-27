import React from 'react';
import { Stepper } from '../ui/Stepper';

export function ExamStepper({ examId, currentStep, validity = {} }) {
  const steps = [
    {
      key: 'details',
      label: 'Details',
      to: `/examiner/exams/${examId}/builder/details`,
      valid: !!validity.details,
    },
    {
      key: 'questions',
      label: 'Questions',
      to: `/examiner/exams/${examId}/builder/questions`,
      valid: !!validity.questions,
    },
    {
      key: 'candidates',
      label: 'Candidates',
      to: `/examiner/exams/${examId}/builder/candidates`,
      valid: !!validity.candidates,
    },
    {
      key: 'review',
      label: 'Review & Publish',
      to: `/examiner/exams/${examId}/builder/review`,
      valid: !!validity.review,
    },
  ];

  return <Stepper steps={steps} currentKey={currentStep} />;
}
