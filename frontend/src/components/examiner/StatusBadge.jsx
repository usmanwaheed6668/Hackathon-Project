import React from 'react';
import { ExamStatus } from '../../utils/constants';
import { Badge } from '../ui/Badge';

export function StatusBadge({ status }) {
  const variant =
    status === ExamStatus.Ongoing
      ? 'answered'
      : status === ExamStatus.Upcoming
      ? 'info'
      : status === ExamStatus.Completed
      ? 'primary'
      : 'unvisited';
  return <Badge variant={variant}>{status}</Badge>;
}
