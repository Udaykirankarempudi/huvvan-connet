import React from 'react';
import { ArrowLeft, ArrowRight, GraduationCap } from 'lucide-react';
import { Logo } from '../components/Logo';
import '../styles/royalMetallicAuth.css';

export const SignupPage: React.FC = () => (
  <div className="royal-metallic-auth royal-metallic-auth--student">
    <header className="rm-header">
      <a href="/" aria-label="HUVVAN CONNECT Home" className="shrink-0">
        <Logo inverted />
      </a>
      <a
        href="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C0C0C0] hover:text-[#F3D77F] transition-colors whitespace-nowrap"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Back to Home</span>
        <span className="sm:hidden">Home</span>
      </a>
    </header>

    <main className="rm-split">
      {/* LEFT — Photorealistic Royal Metallic 3D Artwork */}
      <section className="rm-visual-pane">
        <div className="hidden sm:flex justify-center mb-6 w-full max-w-[420px]">
          <img
            src="/assets/metallic/student-rings.jpg"
            alt=""
            className="w-full h-auto rounded-2xl object-cover select-none"
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 78% 78% at 50% 50%, black 52%, transparent 100%)',
              maskImage:
                'radial-gradient(ellipse 78% 78% at 50% 50%, black 52%, transparent 100%)',
            }}
            loading="eager"
            decoding="async"
          />
        </div>
        <div className="space-y-3 max-w-lg">
          <h1 className="font-display text-3xl sm:text-4xl xl:text-[2.85rem] font-extrabold leading-[1.08] tracking-tight">
            <span className="rm-text-silver">Build Your</span>{' '}
            <span className="rm-text-gold">Tomorrow.</span>
          </h1>
          <p className="text-sm sm:text-base text-[#9CA3AF] leading-relaxed">
            Create your Student account to explore events and Connect with the Future.
          </p>
        </div>
      </section>

      {/* RIGHT — Matte-Black Student Signup Card */}
      <section className="rm-form-pane">
        <div className="rm-card space-y-5">
          <div className="text-center space-y-1.5">
            <h2 className="font-display text-2xl font-extrabold tracking-tight">
              <span className="rm-text-silver">Create Your</span>{' '}
              <span className="rm-text-gold">Account</span>
            </h2>
            <p className="text-sm text-[#9CA3AF]">
              Public registration is available for Student accounts.
            </p>
          </div>

          <a
            href="/student/signup/"
            className="group flex items-center justify-between gap-4 rounded-xl border border-[#2B2D30] bg-[#141416] p-4 hover:border-[rgba(243,215,127,0.52)] hover:bg-[#202124] transition-all"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="rm-medallion h-11 w-11 shrink-0">
                <GraduationCap className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-[#E5E7EB] group-hover:text-[#F3D77F] transition-colors">
                  Student Signup
                </p>
                <p className="text-xs text-[#9CA3AF] leading-snug mt-0.5">
                  Create your Student account with Name &amp; Password.
                </p>
              </div>
            </div>
            <ArrowRight
              className="h-4 w-4 text-[#9CA3AF] group-hover:text-[#F3D77F] group-hover:translate-x-0.5 transition-all shrink-0"
              aria-hidden="true"
            />
          </a>

          <div className="border-t border-[rgba(212,175,55,0.2)] pt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <a
              href="/student/login/"
              className="font-semibold text-[#F3D77F] hover:underline underline-offset-4"
            >
              Already have an account? Login
            </a>
            <a
              href="/"
              className="inline-flex items-center gap-1 text-[#9CA3AF] hover:text-[#E5E7EB] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to Home
            </a>
          </div>
        </div>
      </section>
    </main>

    <footer className="rm-footer">
      HUVVAN CONNECT · Connect with the Future.
    </footer>
  </div>
);
