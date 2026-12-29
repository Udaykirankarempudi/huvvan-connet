import React, { useEffect } from 'react';
import ReactDOM from 'react-dom/client';
import '../index.css';
import '../styles/royalMetallicAuth.css';

const HostSignupRedirect: React.FC = () => {
  useEffect(() => {
    window.location.replace('/host/login/');
  }, []);

  return (
    <div className="royal-metallic-loader royal-metallic-auth--host">
      <div className="rm-card text-center space-y-4">
        <h1 className="font-display text-lg font-extrabold text-[#E5E7EB]">
          Host Login Only
        </h1>
        <p className="text-sm text-[#9CA3AF]">
          Public Host registration is disabled. Hosts are provisioned by an Administrator. Redirecting to Host Login…
        </p>
        <a href="/host/login/" className="rm-btn-primary text-xs">
          Go to Host Login
        </a>
      </div>
    </div>
  );
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HostSignupRedirect />
  </React.StrictMode>
);
