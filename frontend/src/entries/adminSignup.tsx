import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import '../index.css';
import '../styles/royalMetallicAuth.css';

const AdminSignupRedirect: React.FC = () => {
  useEffect(() => {
    window.location.replace('/admin/login/');
  }, []);

  return (
    <div className="royal-metallic-loader royal-metallic-auth--admin">
      <div className="rm-card text-center space-y-4">
        <h1 className="font-display text-lg font-extrabold text-[#E5E7EB]">
          Admin Login Only
        </h1>
        <p className="text-sm text-[#9CA3AF]">
          Public Admin registration is disabled. Redirecting to Admin Login…
        </p>
        <a href="/admin/login/" className="rm-btn-primary text-xs">
          Go to Admin Login
        </a>
      </div>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AdminSignupRedirect />
  </React.StrictMode>
);
