import React from 'react';
import ReactDOM from 'react-dom/client';
import '../index.css';
import { ConvexGate } from '../ConvexGate';
import { LoginPage } from '../pages/LoginPage';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConvexGate>
      <LoginPage />
    </ConvexGate>
  </React.StrictMode>
);

