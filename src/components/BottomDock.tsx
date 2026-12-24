import React from 'react';
import { Home, BookOpen, Plus, CalendarCheck2, UserRound } from 'lucide-react';
import { TabId } from '../types';
import { haptic } from '../lib/utils';

const ITEMS: { id: TabId; label: string; icon: React.ComponentType<any>; center?: boolean }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'course', label: 'Course', icon: BookOpen },
  { id: 'submit', label: 'Submit', icon: Plus, center: true },
  { id: 'attendance', label: 'Attend', icon: CalendarCheck2 },
  { id: 'profile', label: 'Profile', icon: UserRound },
];

export function BottomDock({
  activeTab,
  darkMode = false,
  onSelect,
  pendingCount,
}: {
  activeTab: TabId;
  darkMode?: boolean;
  onSelect: (tab: TabId) => void;
  pendingCount: number;
}) {
  return (
    <nav
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-28px)] max-w-[432px]"
      aria-label="Main navigation"
    >
      <div
        className={`rounded-[26px] px-2 py-1.5 flex items-center justify-around ${
          darkMode
            ? 'bg-[#0E0E13] border border-[#242430] shadow-[0_14px_38px_rgba(0,0,0,0.85)]'
            : 'bg-white/95 shadow-[0_14px_40px_-10px_rgba(27,26,29,0.22),0_0_0_0.5px_rgba(27,26,29,0.1)]'
        }`}
      >
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                haptic(10);
                onSelect(item.id);
              }}
              className={`tap relative flex flex-col items-center justify-center min-w-[58px] py-1.5 px-1 rounded-[18px] transition-colors ${
                active && !item.center ? (darkMode ? 'bg-[#1B1B24]' : 'bg-[#F4F4F6]') : ''
              }`}
              aria-current={active ? 'page' : undefined}
            >
              <span className="relative z-10 flex items-center justify-center">
                {item.center ? (
                  <span
                    className={`w-9 h-9 rounded-[14px] flex items-center justify-center ${
                      active
                        ? 'bg-[#D97757] text-white'
                        : darkMode
                        ? 'bg-[#F5F5F7] text-[#111114]'
                        : 'bg-[#1B1A1D] text-white'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" strokeWidth={2.4} />
                  </span>
                ) : (
                  <Icon
                    className={`w-[20px] h-[20px] ${
                      active
                        ? darkMode
                          ? 'text-[#F5F5F7]'
                          : 'text-[#1B1A1D]'
                        : 'text-[#8E8B95]'
                    }`}
                    strokeWidth={active ? 2.4 : 1.9}
                  />
                )}
                {item.id === 'home' && pendingCount > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#D97757] text-[9.5px] font-bold text-white flex items-center justify-center">
                    {pendingCount > 9 ? '9+' : pendingCount}
                  </span>
                )}
              </span>
              {!item.center && (
                <span
                  className={`relative z-10 text-[10px] mt-1 font-semibold leading-none ${
                    active
                      ? darkMode
                        ? 'text-[#F5F5F7]'
                        : 'text-[#1B1A1D]'
                      : 'text-[#8E8B95]'
                  }`}
                >
                  {item.label}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
