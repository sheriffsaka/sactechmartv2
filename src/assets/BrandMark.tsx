import React from 'react';

interface BrandMarkProps {
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'w-7 h-7' }) => {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill="#0F172A" />
      <path
        d="M10.5 11.5C10.5 9.84315 11.8431 8.5 13.5 8.5H18.5C20.1569 8.5 21.5 9.84315 21.5 11.5V12.5H10.5V11.5Z"
        stroke="#2DD4BF"
        strokeWidth="1.75"
      />
      <rect x="8.5" y="12.5" width="15" height="11" rx="2.5" stroke="#FFFFFF" strokeWidth="1.75" />
      <path d="M13 17.5L15.25 19.75L19.5 15.5" stroke="#2DD4BF" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
