import React from 'react';
import { Edit2, KeyRound, Lock } from 'lucide-react';
import { Role } from '../../../utils/constants';
import { formatPKTDate, getInitials } from '../../../utils/formatters';
import { Badge } from '../../../components/ui/Badge';
import { Switch } from '../../../components/ui/Switch';
import { Table } from '../../../components/ui/Table';
import { Tooltip } from '../../../components/ui/Tooltip';

function roleBadgeStyle(role) {
  if (role === Role.Admin) {
    return 'bg-inverse-surface text-inverse-on-surface border border-inverse-surface';
  }
  if (role === Role.Examiner) {
    return 'bg-primary-tint text-primary border border-primary/20';
  }
  return 'bg-surface-container text-on-surface border border-border-subtle';
}

export function UserTable({
  users = [],
  currentUserId,
  onEdit,
  onResetPassword,
  onToggleStatus,
}) {
  const columns = [
    {
      key: 'fullName',
      header: 'Name',
      headerClassName: 'w-[240px]',
      render: (u) => {
        const isSelf = u.id === currentUserId;
        return (
          <div className="flex items-center gap-3 min-w-0 max-w-[220px]">
            <div className="w-8 h-8 rounded-full bg-surface-container text-on-surface font-mono text-xs font-semibold flex items-center justify-center shrink-0">
              {getInitials(u.fullName)}
            </div>
            <span
              className="font-medium text-on-surface truncate"
              title={`${u.fullName}${isSelf ? ' (You)' : ''}`}
            >
              {u.fullName}
              {isSelf && (
                <span className="ml-1.5 text-xs font-normal text-primary">(You)</span>
              )}
            </span>
          </div>
        );
      },
    },
    {
      key: 'email',
      header: 'Email',
      headerClassName: 'w-[250px]',
      render: (u) => (
        <span
          className="text-on-surface-variant block truncate max-w-[230px]"
          title={u.email}
        >
          {u.email}
        </span>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      headerClassName: 'w-[120px]',
      render: (u) => (
        <span
          className={`inline-flex items-center h-6 px-2.5 rounded-full text-xs font-medium ${roleBadgeStyle(
            u.role
          )}`}
        >
          {u.role}
        </span>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      headerClassName: 'w-[120px]',
      render: (u) => {
        const isSelf = u.id === currentUserId;
        if (isSelf) {
          return (
            <Tooltip text="You can't deactivate your own account">
              <div className="inline-flex items-center gap-2">
                <Switch
                  checked={u.isActive}
                  disabled
                  ariaLabel={`Status for ${u.fullName}`}
                />
                <Lock className="w-3.5 h-3.5 text-on-surface-variant" strokeWidth={1.5} />
              </div>
            </Tooltip>
          );
        }
        return (
          <div className="inline-flex items-center gap-2">
            <Switch
              checked={u.isActive}
              onChange={() => onToggleStatus(u)}
              ariaLabel={`Toggle active status for ${u.fullName}`}
            />
            <Badge variant={u.isActive ? 'answered' : 'unvisited'}>
              {u.isActive ? 'Active' : 'Inactive'}
            </Badge>
          </div>
        );
      },
    },
    {
      key: 'createdAt',
      header: 'Created',
      headerClassName: 'w-[130px]',
      render: (u) => (
        <span className="font-mono text-xs text-on-surface-variant whitespace-nowrap">
          {formatPKTDate(u.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      headerClassName: 'w-[170px]',
      render: (u) => (
        <div className="inline-flex items-center justify-end gap-2 whitespace-nowrap">
          <button
            type="button"
            onClick={() => onEdit(u)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-on-surface border border-border-subtle hover:bg-surface-container-low transition-colors cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5" strokeWidth={1.5} />
            Edit
          </button>
          <button
            type="button"
            onClick={() => onResetPassword(u)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-on-surface-variant border border-border-subtle hover:bg-surface-container-low hover:text-on-surface transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" strokeWidth={1.5} />
            Reset
          </button>
        </div>
      ),
    },
  ];

  return (
    <Table
      columns={columns}
      rows={users}
      keyField="id"
      caption="Platform user accounts"
    />
  );
}
