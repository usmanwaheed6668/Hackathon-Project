import React from 'react';
import { Table } from '../ui/Table';

export function ImportErrorTable({ errors = [] }) {
  const columns = [
    {
      key: 'row',
      header: 'Row',
      render: (e) => <span className="font-mono text-xs font-semibold">{e.row}</span>,
    },
    {
      key: 'field',
      header: 'Field',
      render: (e) => <span className="font-mono text-xs text-primary">{e.field}</span>,
    },
    {
      key: 'value',
      header: 'Value',
      render: (e) => (
        <span className="font-mono text-xs text-on-surface-variant truncate block max-w-[160px]">
          {e.value || '—'}
        </span>
      ),
    },
    {
      key: 'message',
      header: 'What to fix',
      render: (e) => <span className="text-xs text-danger">{e.message}</span>,
    },
  ];

  return <Table columns={columns} rows={errors} keyField="row" caption="Import validation errors" />;
}
