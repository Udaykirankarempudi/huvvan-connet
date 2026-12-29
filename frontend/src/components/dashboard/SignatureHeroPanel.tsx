import React from 'react';

interface SignatureHeroPanelProps {
  eyebrow: string;
  heading: React.ReactNode;
  description: string;
  artworkSrc: string;
  artworkAlt: string;
  actions?: React.ReactNode;
}

export const SignatureHeroPanel: React.FC<SignatureHeroPanelProps> = ({
  eyebrow,
  heading,
  description,
  artworkSrc,
  artworkAlt,
  actions,
}) => {
  return (
    <section className="sig-hero-panel">
      <div className="sig-hero-content">
        <p className="sig-hero-eyebrow">{eyebrow}</p>
        <h2 className="sig-hero-heading">{heading}</h2>
        <p className="sig-hero-desc">{description}</p>
        {actions && <div className="sig-hero-actions">{actions}</div>}
      </div>
      <div className="sig-hero-media" aria-hidden="true">
        <img
          src={artworkSrc}
          alt={artworkAlt}
          className="sig-hero-img"
          loading="eager"
          decoding="async"
        />
      </div>
    </section>
  );
};

