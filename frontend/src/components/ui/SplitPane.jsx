import React from 'react';

export function SplitPane({ left, right, leftClassName = 'col-span-7', rightClassName = 'col-span-5' }) {
  return (
    <div className="grid grid-cols-12 gap-6 items-start">
      <div className={leftClassName}>{left}</div>
      <div className={rightClassName}>{right}</div>
    </div>
  );
}
