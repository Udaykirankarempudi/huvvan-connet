import React from 'react';

export type RoyalRole = 'student' | 'admin' | 'host';

interface RoyalMetallicVisualProps {
  role: RoyalRole;
  variant?: 'login' | 'signup' | 'loader';
}

export const RoyalMetallicVisual: React.FC<RoyalMetallicVisualProps> = ({
  role,
  variant = 'login',
}) => {
  const isLoader = variant === 'loader';
  const isAdmin = role === 'admin';
  const isSignup = variant === 'signup';

  return (
    <div
      className={`rm-sculpture ${isLoader ? 'rm-sculpture--loader' : ''}`}
      aria-hidden="true"
    >
      <div className="rm-glow" />

      {isAdmin ? (
        <>
          <div className="rm-arch-frame rm-arch-outer" />
          <div className="rm-arch-frame rm-arch-inner" />
          <div className="rm-ring rm-ring-thin" />
        </>
      ) : (
        <>
          <div className="rm-ring rm-ring-thin" />
          <div className="rm-ring rm-ring-gold" />
          <div className="rm-ring rm-ring-silver" />
        </>
      )}

      {!isLoader && (
        <>
          <div className="rm-node-gold" />
          <div className="rm-node-silver" />
        </>
      )}

      <div className={`rm-core ${isSignup || isAdmin ? 'rm-core--cube' : ''}`}>
        <img
          src="/huvvan-logo.png"
          alt=""
          className={`${
            isLoader ? 'w-9 h-9' : 'w-12 h-12 lg:w-14 lg:h-14'
          } object-contain select-none drop-shadow-[0_6px_16px_rgba(212,175,55,0.35)]`}
          loading="eager"
          decoding="async"
        />
      </div>
    </div>
  );
};

