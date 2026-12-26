import React from 'react';
import ReactDOM from 'react-dom/client';
import '../index.css';
import { ConvexGate } from '../ConvexGate';
import { SignupPage } from '../pages/SignupPage';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConvexGate>
      <SignupPage />
    </ConvexGate>
  </React.StrictMode>
);

