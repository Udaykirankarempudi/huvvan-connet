import React from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, QrCode, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/Logo';
import { isClerkConfigured } from '../ConvexGate';
import { UnifiedAuthGateway } from '../components/UnifiedAuthGateway';

export const LoginPage: React.FC = () => {
  if (isClerkConfigured) {
    return <UnifiedAuthGateway />;
  }

  return (
  <div className="min-h-screen bg-[#F7F7FF] flex flex-col justify-between px-4 py-10">
    <div className="max-w-xl w-full mx-auto my-auto space-y-6">
      <div className="flex justify-center">
        <a href="/" aria-label="HUVVAN CONNECT Home">
          <Logo />
        </a>
      </div>
      <div className="hc-card p-7 sm:p-8 space-y-5">
        <div className="text-center space-y-1.5">
          <h1 className="font-display text-2xl font-extrabold text-[#171936]">
            Choose Your Login Portal
          </h1>
          <p className="text-sm text-[#747895]">
            Sign in using your registered Name and Password.
          </p>
        </div>

        <div className="grid gap-3">
          {[
            {
              href: '/student/login/',
              label: 'Student Login',
              desc: 'Explore events, submit payments, and download tickets.',
              icon: GraduationCap,
              accent: 'bg-[#EDE8FF] text-[#7047F5]',
            },
            {
              href: '/host/login/',
              label: 'Host Login',
              desc: 'Verify entry tickets and record event attendance.',
              icon: QrCode,
              accent: 'bg-blue-50 text-[#3987FF]',
            },
            {
              href: '/admin/login/',
              label: 'Admin Login',
              desc: 'Manage events, payment verification, and approvals.',
              icon: ShieldCheck,
              accent: 'bg-indigo-100 text-[#17145C]',
            },
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="flex items-center justify-between gap-4 rounded-xl border border-[#E8E8F5] bg-white p-4 hover:border-[#7047F5]/50 hover:bg-[#F7F5FF] transition-all"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.accent}`}>
                  <item.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#171936]">{item.label}</p>
                  <p className="text-xs text-[#747895] truncate">{item.desc}</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#747895] shrink-0" />
            </a>
          ))}
        </div>

        <div className="border-t border-[#E8E8F5] pt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <a href="/signup.html" className="font-semibold text-[#7047F5] hover:underline">
            Need an account? Sign up
          </a>
          <a href="/" className="inline-flex items-center gap-1 text-[#747895] hover:text-[#171936]">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </a>
        </div>
      </div>
    </div>
  </div>
  );
};
