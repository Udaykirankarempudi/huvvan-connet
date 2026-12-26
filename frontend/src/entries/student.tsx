import React from 'react';
import ReactDOM from 'react-dom/client';
import '../index.css';
import { ConvexGate } from '../ConvexGate';
import { ProtectedWorkspaceGuard } from '../components/ProtectedWorkspaceGuard';
import { StudentDashboard } from '../pages/StudentDashboard';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConvexGate>
      <ProtectedWorkspaceGuard requiredRole="student">
        <StudentDashboard />
      </ProtectedWorkspaceGuard>
    </ConvexGate>
  </React.StrictMode>
);
