import React from 'react';
import { formatMarks, formatPercent } from '../../utils/formatters';
import { Badge } from '../ui/Badge';

export function ScorePill({ score, totalMarks, percentage }) {
  return (
    <Badge variant="primary" className="font-mono font-semibold">
      {formatMarks(score)} / {formatMarks(totalMarks)}
      {percentage !== undefined && ` (${formatPercent(percentage)})`}
    </Badge>
  );
}
