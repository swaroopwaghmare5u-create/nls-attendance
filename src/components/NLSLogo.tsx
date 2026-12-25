import React from 'react';

export function NLSWordmark({ className = 'h-7 w-auto', darkMode = false }: { className?: string; darkMode?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <img
        src="./icon-192.png?v=2"
        alt=""
        className="w-7 h-7 rounded-lg shadow-[0_2px_8px_rgba(27,26,29,0.14)]"
      />
      <span
        className={`font-extrabold text-[19px] tracking-[-0.045em] leading-none flex items-baseline ${
          darkMode ? 'text-[#F5F5F7]' : 'text-[#1B1A1D]'
        }`}
        aria-label="NLS Attendance"
      >
        NLS
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D97757] ml-0.5 mb-[1px]" />
      </span>
    </span>
  );
}
