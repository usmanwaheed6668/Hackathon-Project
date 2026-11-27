import React from 'react';
import { IncidentType, IncidentTypeLabels } from '../../utils/constants';
import { Badge } from '../ui/Badge';

export function IncidentLabel({ type }) {
  const variant =
    type === IncidentType.Reconnected
      ? 'answered'
      : type === IncidentType.Offline || type === IncidentType.LateSyncRejected
      ? 'danger'
      : type === IncidentType.TabHidden ||
        type === IncidentType.FullscreenExit ||
        type === IncidentType.PasteBlocked
      ? 'review'
      : 'info';

  return <Badge variant={variant}>{IncidentTypeLabels[type] || type}</Badge>;
}
