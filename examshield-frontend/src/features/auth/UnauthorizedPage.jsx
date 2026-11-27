import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

export function UnauthorizedPage({ mode = 'notfound' }) {
  const isUnauth = mode === 'unauthorized';

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-8">
      <Card className="max-w-md w-full text-center space-y-5" padding="p-8">
        <div className="w-14 h-14 rounded-xl bg-danger-bg text-danger flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" strokeWidth={1.5} />
        </div>
        <div className="space-y-1.5">
          <div className="font-mono text-xs font-semibold uppercase tracking-wider text-outline">
            {isUnauth ? '403 · Access Restricted' : '404 · Page Not Found'}
          </div>
          <h1 className="text-2xl font-semibold text-on-surface">
            {isUnauth ? 'You do not have access to this page' : 'Page not found'}
          </h1>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            {isUnauth
              ? 'Your current account role cannot open this section. Return to your portal or sign in with an authorized account.'
              : 'The page you requested does not exist or may have moved.'}
          </p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link to="/candidate">
            <Button variant="primary">Go to My Exams</Button>
          </Link>
          <Link to="/login">
            <Button variant="secondary">Sign in</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
