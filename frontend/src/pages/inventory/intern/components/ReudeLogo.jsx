import React from 'react';

/**
 * 100% Authentic HD REUDE Technologies Logo
 * Crystal clear HD with 0 black background and clean transparency.
 */
export default function ReudeLogo({
  size = 'default',
  isIconOnly = false,
  className = '',
  onClick = null
}) {
  const isSmall = size === 'small';
  const isLarge = size === 'large';

  const heightClass = isIconOnly
    ? 'h-12 w-12 object-contain'
    : isSmall
    ? 'h-9 sm:h-10 w-auto object-contain'
    : isLarge
    ? 'h-14 sm:h-16 w-auto object-contain'
    : 'h-11 sm:h-12 w-auto object-contain';

  const logoSrc = isIconOnly
    ? '/assets/reude-icon-512.png'
    : '/assets/reude-logo.png';

  return (
    <div
      className={`inline-flex items-center select-none ${className}`}
      onClick={onClick}
    >
      <img
        src={logoSrc}
        alt="REUDE Technologies"
        className={`${heightClass} transition-transform duration-150 hover:scale-[1.02] cursor-pointer drop-shadow-xs`}
        title="REUDE Technologies"
        loading="eager"
        decoding="async"
      />
    </div>
  );
}
