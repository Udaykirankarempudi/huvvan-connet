import React from 'react';
import ReactDOM from 'react-dom/client';
import { ConvexProvider } from 'convex/react';
import '../index.css';
import { convexClient, isConvexConfigured } from '../lib/convexClient';
import { PublicWebsite } from '../pages/PublicWebsite';

const App = () =>
  isConvexConfigured && convexClient ? (
    <ConvexProvider client={convexClient}>
      <PublicWebsite />
    </ConvexProvider>
  ) : (
    <PublicWebsite />
  );

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

