import React, { useState } from 'react';
import { Code2, GraduationCap, Lightbulb, Users } from 'lucide-react';

const FLOATING_LABELS = [
  { icon: Code2, label: 'Hackathons', style: { top: '4%', left: '2%', animationDelay: '0s' } },
  { icon: GraduationCap, label: 'Workshops', style: { top: '6%', right: '2%', animationDelay: '1.1s' } },
  { icon: Lightbulb, label: 'Innovation', style: { bottom: '18%', left: '0%', animationDelay: '2.2s' } },
  { icon: Users, label: 'Collaboration', style: { bottom: '20%', right: '0%', animationDelay: '3.1s' } },
];

export const HeroLogo3D: React.FC = () => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -(py * 5), ry: px * 5 });
  };

  const handleLeave = () => setTilt({ rx: 0, ry: 0 });

  return (
    <div
      className="hc-laptop-stage hc-pub-enter"
      style={{ animationDelay: '120ms' }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      aria-label="HUVVAN CONNECT workspace preview"
    >
      {/* Brushed metallic geometric backing shapes */}
      <div className="hc-laptop-shape hc-laptop-shape-1" aria-hidden="true" />
      <div className="hc-laptop-shape hc-laptop-shape-2" aria-hidden="true" />

      {/* Floating metallic gold & silver geometric accents */}
      <div className="hc-geo-ring hidden sm:block" aria-hidden="true" />
      <div className="hc-geo-prism hidden sm:block" aria-hidden="true" />
      <div className="hc-geo-cube-gold hidden sm:block" aria-hidden="true" />

      {/* Floating feature labels */}
      {FLOATING_LABELS.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.label} className="hc-float-pill hidden sm:inline-flex" style={item.style}>
            <Icon className="h-3.5 w-3.5 text-[#F3D77F]" aria-hidden="true" />
            <span>{item.label}</span>
          </div>
        );
      })}

      {/* Realistic black metallic 3D laptop displaying the original HUVVAN logo */}
      <div
        className="hc-laptop-rig"
        style={{ transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` }}
      >
        <div className="hc-laptop-lid">
          <div className="hc-laptop-cam" aria-hidden="true" />
          <div className="hc-laptop-screen">
            <img
              src="/huvvan-logo.png"
              alt="HUVVAN CONNECT Logo"
              className="w-24 sm:w-32 md:w-36 h-auto object-contain select-none drop-shadow-[0_6px_18px_rgba(212,175,55,0.28)]"
              loading="eager"
              decoding="async"
            />
            <p className="font-display text-sm sm:text-base font-extrabold tracking-tight">
              <span className="hc-text-silver">HUVVAN</span>{' '}
              <span className="hc-text-gold">CONNECT</span>
            </p>
            <p className="text-[11px] font-medium text-[#9CA3AF]">Connect with the Future.</p>
          </div>
        </div>
        <div className="hc-laptop-base" aria-hidden="true">
          <div className="hc-laptop-notch" />
        </div>
      </div>

      <div className="hc-laptop-shadow" aria-hidden="true" />
    </div>
  );
};
