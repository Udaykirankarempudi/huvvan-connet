import React from 'react';
import ReactDOM from 'react-dom/client';
import '../index.css';
import { ConvexGate } from '../ConvexGate';
import { ProtectedWorkspaceGuard } from '../components/ProtectedWorkspaceGuard';
import { AdminDashboard } from '../pages/AdminDashboard';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConvexGate>
      <ProtectedWorkspaceGuard requiredRole="admin">
        <AdminDashboard />
      </ProtectedWorkspaceGuard>
    </ConvexGate>
  </React.StrictMode>
);
