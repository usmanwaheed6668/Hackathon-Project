import React from 'react';
import { Link } from 'react-router-dom';
import { Download, History, Search } from 'lucide-react';
import { Role } from '../../../utils/constants';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { Switch } from '../../../components/ui/Switch';

export function UserFilters({
  search,
  onSearchChange,
  role,
  onRoleChange,
  activeOnly,
  onActiveOnlyChange,
  onExportCsv,
  exporting = false,
}) {
  return (
    <Card padding="p-4" className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-3 flex-1">
        <div className="w-full sm:w-72">
          <Input
            aria-label="Search users by name or email"
            placeholder="Search name or email..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            rightElement={
              <Search className="w-4 h-4 text-on-surface-variant" strokeWidth={1.5} />
            }
          />
        </div>

        <div className="w-44">
          <Select
            aria-label="Filter by role"
            value={role}
            onChange={(e) => onRoleChange(e.target.value)}
            options={[
              { value: '', label: 'All roles' },
              { value: Role.Admin, label: 'Admin' },
              { value: Role.Examiner, label: 'Examiner' },
              { value: Role.Candidate, label: 'Candidate' },
            ]}
          />
        </div>

        <Switch
          checked={activeOnly}
          onChange={onActiveOnlyChange}
          label="Show active accounts only"
        />
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button variant="secondary" size="sm" onClick={onExportCsv} loading={exporting}>
          <Download className="w-4 h-4" strokeWidth={1.5} />
          Export CSV
        </Button>
        <Link to="/admin/audit-log">
          <Button variant="ghost" size="sm">
            <History className="w-4 h-4" strokeWidth={1.5} />
            Audit log
          </Button>
        </Link>
      </div>
    </Card>
  );
}
