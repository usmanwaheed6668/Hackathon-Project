import React from 'react';
import { Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

export function ComingSoonPage({ roleName }) {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-8">
      <Card className="max-w-md w-full text-center space-y-5">
        <div className="w-12 h-12 rounded-xl bg-primary-tint text-primary flex items-center justify-center mx-auto">
          <Shield className="w-6 h-6" strokeWidth={1.5} />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-on-surface">{roleName} Portal — Coming soon</h1>
          <p className="text-sm text-on-surface-variant mt-2">
            Signed in as <span className="font-medium text-on-surface">{user?.email}</span>. Only the Candidate phase is active in this release.
          </p>
        </div>
        <Button variant="secondary" onClick={() => logout()} className="w-full">
          Sign out
        </Button>
      </Card>
    </div>
  );
}
