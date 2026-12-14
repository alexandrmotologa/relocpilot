"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarClock,
  Compass,
  Database,
  Globe2,
  Menu,
  Radar,
  RotateCcw,
  Settings,
  X,
} from "lucide-react";
import { useWorkspace } from "@/lib/storage/store";
import { SettingsModal } from "./SettingsModal";

const NAV_ITEMS = [
  { href: "/", label: "Command Center", icon: Radar },
  { href: "/cases", label: "Relocation Cases", icon: CalendarClock },
  { href: "/wfa-tracker", label: "183-Day WFA Radar", icon: Globe2 },
  { href: "/corridors", label: "Corridors & Export", icon: Compass },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { persistenceMode, resetDemoWorkspace, toasts, dismissToast } = useWorkspace();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F0FDFA] text-[#1E293B]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0F766E] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>
      <header className="no-print sticky top-0 z-40 border-b border-[#99F6E4] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="no-wrap-control flex items-center gap-2.5 group">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-sm">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
                  <polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5 15.5 8.5" fill="currentColor" />
                </svg>
              </div>
              <div className="min-w-0">
                <span className="font-display block text-lg font-bold tracking-tight text-[#1E293B]">
                  RelocPilot
                </span>
                <span className="hidden sm:block text-[11px] font-medium text-[#475569]">
                  Global Mobility &amp; 183-Day Radar
                </span>
              </div>
            </Link>
          </div>

          <nav aria-label="Primary" className="hidden lg:flex items-center gap-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`no-wrap-control inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#0F766E] text-white"
                      : "text-[#334155] hover:bg-[#CCFBF1]/70 hover:text-[#115E59]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span
              className={`no-wrap-control hidden sm:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                persistenceMode === "supabase"
                  ? "border-[#99F6E4] bg-[#CCFBF1] text-[#115E59]"
                  : "border-[#CBD5E1] bg-[#F8FAFC] text-[#334155]"
              }`}
            >
              <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{persistenceMode === "supabase" ? "Supabase Sync" : "Local Mode"}</span>
            </span>

            <button
              type="button"
              onClick={resetDemoWorkspace}
              title="Reset demo data"
              className="no-wrap-control hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#99F6E4] bg-white px-3 py-1.5 text-xs font-semibold text-[#115E59] hover:bg-[#F0FDFA]"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Reset Demo</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open mobility settings"
              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-[#99F6E4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1E293B] hover:bg-[#F0FDFA]"
            >
              <Settings className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              className="no-wrap-control inline-flex lg:hidden items-center justify-center rounded-lg border border-[#99F6E4] bg-white p-2 text-[#1E293B]"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-[#CCFBF1] bg-white px-4 py-3 lg:hidden">
            <nav aria-label="Mobile Navigation" className="flex flex-col gap-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`no-wrap-control inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                      active
                        ? "bg-[#0F766E] text-white"
                        : "text-[#334155] hover:bg-[#F0FDFA]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  resetDemoWorkspace();
                  setMobileMenuOpen(false);
                }}
                className="no-wrap-control mt-1 inline-flex items-center gap-2 rounded-lg border border-[#99F6E4] px-3 py-2 text-sm font-medium text-[#115E59]"
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Reset Demo Data</span>
              </button>
            </nav>
          </div>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 focus:outline-none">
        {children}
      </main>

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
        >
          {toasts.map((toast) => {
            const toneStyle =
              toast.tone === "error"
                ? "border-[#FDBA74] bg-[#FFF7ED] text-[#9A3412]"
                : toast.tone === "warning"
                  ? "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]"
                  : "border-[#99F6E4] bg-white text-[#1E293B]";
            return (
              <div
                key={toast.id}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 shadow-lg ${toneStyle}`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{toast.title}</p>
                  {toast.detail && <p className="mt-0.5 text-xs opacity-90">{toast.detail}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="no-wrap-control rounded p-1 hover:bg-black/5"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
