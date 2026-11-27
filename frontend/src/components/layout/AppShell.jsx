import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

export function AppShell({ breadcrumbs = [], children }) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="lg:pl-[248px] min-w-0">
        <Topbar breadcrumbs={breadcrumbs} onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="pt-14 px-4 sm:px-6 lg:px-8 pb-12 max-w-[1440px] w-full mx-auto">
          <div className="pt-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
