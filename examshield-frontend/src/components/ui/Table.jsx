import React from 'react';

export function Table({ columns, rows, keyField = 'id', caption = '', onRowClick }) {
  return (
    <div className="w-full overflow-x-auto bg-surface-container-lowest rounded-xl border border-border-subtle shadow-[var(--shadow-card)]">
      <table className="w-full border-collapse text-left">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="bg-surface-container-low border-b border-border-subtle">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-on-surface-variant ${
                  col.align === 'right' ? 'text-right' : ''
                } ${col.headerClassName || ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {rows.map((row) => (
            <tr
              key={row[keyField]}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`h-12 bg-surface-container-lowest hover:bg-surface-container-low/60 transition-colors ${
                onRowClick ? 'cursor-pointer' : ''
              }`}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-4 py-3 text-sm text-on-surface ${
                    col.align === 'right' ? 'text-right' : ''
                  } ${col.cellClassName || ''}`}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
