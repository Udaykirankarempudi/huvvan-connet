import React, { useEffect } from 'react';
import '../styles/royalMetallicAuth.css';

export const LoginPage: React.FC = () => {
  useEffect(() => {
    window.location.replace('/');
  }, []);

  return (
    <div className="royal-metallic-loader royal-metallic-auth--student">
      <div className="rm-card text-center space-y-4">
        <h1 className="font-display text-lg font-extrabold text-[#E5E7EB]">
          Redirecting to Home
        </h1>
        <p className="text-sm text-[#9CA3AF]">
          Use your dedicated portal: Student, Admin, or Host Login.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          <a href="/student/login/" className="rm-btn-primary text-xs w-auto px-4">
            Student Login
          </a>
          <a href="/admin/login/" className="rm-btn-secondary text-xs">
            Admin Login
          </a>
          <a href="/host/login/" className="rm-btn-secondary text-xs">
            Host Login
          </a>
        </div>
      </div>
    </div>
  );
};
