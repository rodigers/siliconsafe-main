import React from 'react';

export function Frame({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`crop ${className}`}>
      <i className="crop-mark tl" aria-hidden="true" />
      <i className="crop-mark tr" aria-hidden="true" />
      <i className="crop-mark bl" aria-hidden="true" />
      <i className="crop-mark br" aria-hidden="true" />
      {children}
    </div>
  );
}
