import React from 'react';
import ReactDOM from 'react-dom/client';
import { ConvexGate } from '../ConvexGate';
import { StudentNamePasswordAuthPage } from '../components/StudentNamePasswordAuthPage';
import '../index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConvexGate requireClerk={false}>
      <StudentNamePasswordAuthPage mode="signup" />
    </ConvexGate>
  </React.StrictMode>
);
