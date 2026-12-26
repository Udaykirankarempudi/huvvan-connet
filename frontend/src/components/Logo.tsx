import React from 'react';

interface LogoProps {
  inverted?: boolean;
  compact?: boolean;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({ inverted = false, compact = false, className = '' }) => {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="https://www.freeconvert.com/png-to-svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="36"
          height="36"
          rx="10"
          fill="url(#hcLogoGrad)"
        />
        <path
          d="M11 11V25M25 11V25M11 18H25"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="11" cy="11" r="2.2" fill="#FFFFFF" />
        <circle cx="25" cy="25" r="2.2" fill="#FFFFFF" />
        <circle cx="18" cy="18" r="2.4" fill="#3987FF" stroke="#FFFFFF" strokeWidth="1.4" />
        <defs>
          <linearGradient id="hcLogoGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop stopColor="#7047F5" />
            <stop offset="1" stopColor="#3987FF" />
          </linearGradient>
        </defs>
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={`font-display text-base font-extrabold tracking-tight ${
              inverted ? 'text-white' : 'text-[#17145C]'
            }`}
          >
            HUVVAN <span className={inverted ? 'text-[#A5B4FC]' : 'text-[#7047F5]'}>CONNECT</span>
          </span>
          <span
            className={`mt-0.5 text-[10px] font-medium tracking-wide ${
              inverted ? 'text-indigo-200/80' : 'text-[#747895]'
            }`}
          >
            Connect. Innovate. Build. Grow.
          </span>
        </span>
      )}
    </span>
  );
};

