import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { logEvent } from '../lib/runtime';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected display error' };
  }

  componentDidCatch(error: Error): void {
    logEvent('ERROR', 'ui', 'Uncaught render error', { msg: String(error?.message || 'err').slice(0, 120) });
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#FFFFFF] text-[#1B1A1D]">
        <div className="w-full max-w-[360px] rounded-3xl bg-[#F4F4F6] border border-[#E4E4E7] p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF1F2] text-[#E11D48] mx-auto flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold">Something went wrong</h2>
          <p className="text-xs text-[#6D6B72] leading-relaxed">
            Your saved attendance, notes, and messages are safe. Tap below to reload the screen.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full h-11 rounded-2xl bg-[#1B1A1D] text-white text-xs font-bold inline-flex items-center justify-center gap-2"
          >
            <RefreshCw className="w-4 h-4" /> Reload NLS Attendance
          </button>
        </div>
      </div>
    );
  }
}

export function ViewSkeleton() {
  return (
    <div className="px-4 py-5 space-y-3 nls-fade-in" aria-busy="true" aria-label="Loading view">
      <div className="h-7 w-44 rounded-xl nls-skeleton" />
      <div className="h-24 w-full rounded-3xl nls-skeleton" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-20 rounded-2xl nls-skeleton" />
        <div className="h-20 rounded-2xl nls-skeleton" />
      </div>
      <div className="h-32 w-full rounded-3xl nls-skeleton" />
    </div>
  );
}
