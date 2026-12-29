import React from 'react';

interface LogoProps {
  inverted?: boolean;
  compact?: boolean;
  className?: string;
}

const GOLD_CONNECT_STYLE: React.CSSProperties = {
  color: '#F3D77F',
  background: 'linear-gradient(135deg, #B88632 0%, #F3D77F 25%, #FFF1B8 45%, #D4AF37 70%, #B88632 100%)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  WebkitTextFillColor: 'transparent',
};

export const Logo: React.FC<LogoProps> = ({ inverted = false, compact = false, className = '' }) => {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl overflow-hidden ${
          inverted ? 'bg-[#121318] border border-[rgba(212,175,55,0.42)] p-1 shadow-sm' : 'bg-transparent'
        }`}
      >
        <img
          src="/huvvan-logo.png"
          alt="HUVVAN CONNECT"
          className="h-full w-full object-contain"
        />
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className={`font-display text-base font-extrabold tracking-tight ${
              inverted ? 'text-[#E5E7EB]' : 'text-[#17145C]'
            }`}
          >
            HUVVAN <span style={GOLD_CONNECT_STYLE}>CONNECT</span>
          </span>
          <span
            className={`mt-0.5 text-[10px] font-medium tracking-wide whitespace-nowrap ${
              inverted ? 'text-[#C0C0C0]' : 'text-[#747895]'
            }`}
          >
            Connect with the Future.
          </span>
        </span>
      )}
    </span>
  );
};
