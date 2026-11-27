import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Role } from '../../utils/constants';

function homeForRole(role) {
  if (role === Role.Admin) return '/admin';
  if (role === Role.Examiner) return '/examiner';
  if (role === Role.Candidate) return '/candidate';
  return '/login';
}

export function RoleRoute({ allowedRoles, children }) {
  const { isAuthenticated, user, mustChangePassword } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (mustChangePassword) {
    return <Navigate to="/change-password" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    return <Navigate to={homeForRole(user?.role)} replace />;
  }

  return children;
}
