import React from 'react';
import ReactDOM from 'react-dom/client';
import { ConvexGate } from '../ConvexGate';
import { NamePasswordAuthPage } from '../components/NamePasswordAuthPage';
import '../index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConvexGate>
      <NamePasswordAuthPage role="student" mode="signup" />
    </ConvexGate>
  </React.StrictMode>
);
