import React from 'react';
import { Badge } from './Badge';

export function DiffPill({ difficulty }) {
  const variant =
    difficulty === 'Easy' ? 'answered' : difficulty === 'Hard' ? 'danger' : 'review';
  return <Badge variant={variant}>{difficulty}</Badge>;
}
