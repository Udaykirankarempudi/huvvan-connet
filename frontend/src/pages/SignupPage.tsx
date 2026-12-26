import React from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, Lock, QrCode, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/Logo';

export const SignupPage: React.FC = () => (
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
            Create a Student Account
          </h1>
          <p className="text-sm text-[#747895]">
            Public registration is strictly for Students. Verify your email with Clerk OTP to get started.
          </p>
        </div>

        <a
          href="/login.html"
          className="flex items-center justify-between gap-4 rounded-xl border border-[#7047F5]/30 bg-[#F7F5FF] p-4 hover:border-[#7047F5]/60 transition-all"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDE8FF] text-[#7047F5]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#171936]">Student Registration (Email OTP)</p>
              <p className="text-xs text-[#747895]">Verify your email once and submit your Student profile.</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#7047F5] shrink-0" />
        </a>

        <div className="grid gap-2.5 pt-1">
          <div className="flex items-start gap-3 rounded-xl border border-[#E8E8F5] bg-[#FAFAFF] p-3.5">
            <QrCode className="h-4 w-4 text-[#3987FF] shrink-0 mt-0.5" />
            <div className="text-xs text-[#747895]">
              <p className="font-semibold text-[#171936]">Host Accounts — Invitation Only</p>
              <p className="mt-0.5">Host accounts are created exclusively by an authorized Administrator through the Admin Console. Use your personal invite link after verifying your email.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-[#E8E8F5] bg-[#FAFAFF] p-3.5">
            <ShieldCheck className="h-4 w-4 text-[#17145C] shrink-0 mt-0.5" />
            <div className="text-xs text-[#747895]">
              <p className="font-semibold text-[#171936]">Administrator Accounts — Restricted</p>
              <p className="mt-0.5 inline-flex items-center gap-1">
                <Lock className="h-3 w-3" /> Public Administrator registration is disabled.
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-[#E8E8F5] pt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <a href="/login.html" className="font-semibold text-[#7047F5] hover:underline">
            Already have an account? Login
          </a>
          <a href="/" className="inline-flex items-center gap-1 text-[#747895] hover:text-[#171936]">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </a>
        </div>
      </div>
    </div>
  </div>
);
