import React from 'react';
import ReactDOM from 'react-dom/client';
import '../index.css';
import { ConvexGate } from '../ConvexGate';
import { ProtectedWorkspaceGuard } from '../components/ProtectedWorkspaceGuard';
import { HostDashboard } from '../pages/HostDashboard';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConvexGate>
      <ProtectedWorkspaceGuard requiredRole="host">
        <HostDashboard />
      </ProtectedWorkspaceGuard>
    </ConvexGate>
  </React.StrictMode>
);
