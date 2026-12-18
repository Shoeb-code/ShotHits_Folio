'use client';

import { Button } from '@playgrid/ui';
import { Gamepad2, LogOut, Menu, ShieldCheck, Sparkles, User, X } from 'lucide-react';
import Link from 'next/link';
import React, { useState } from 'react';
import { GameSearch } from '@/components/GameSearch';
import { useAuthStore } from '@/store/useAuthStore';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuthStore();

  return (
    <header className="sticky top-0 z-40 border-b border-[#EAE4FA] bg-white/90 backdrop-blur-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-sky-400 via-violet-500 to-purple-500 flex items-center justify-center shadow-md shadow-violet-200 group-hover:scale-105 transition-transform">
              <Gamepad2 className="w-5 h-5 text-white" />
            </div>
            <span className="text-lg font-extrabold tracking-tight text-[#1E1B4B]">
              Play<span className="text-violet-600">Grid</span>
            </span>
          </Link>

          <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-1">
            <Link
              href="/"
              className="px-3 py-1.5 rounded-full text-sm font-semibold text-slate-600 hover:text-violet-700 hover:bg-violet-50 transition-colors"
            >
              Home
            </Link>
            <Link
              href="/games"
              className="px-3 py-1.5 rounded-full text-sm font-semibold text-slate-600 hover:text-violet-700 hover:bg-violet-50 transition-colors"
            >
              All Games
            </Link>
            <Link
              href="/#categories"
              className="px-3 py-1.5 rounded-full text-sm font-semibold text-slate-600 hover:text-violet-700 hover:bg-violet-50 transition-colors"
            >
              Categories
            </Link>
            <Link
              href="/category/multiplayer"
              className="px-3 py-1.5 rounded-full text-sm font-semibold text-slate-600 hover:text-violet-700 hover:bg-violet-50 transition-colors"
            >
              Multiplayer
            </Link>
            <Link
              href="/#relax-and-play"
              className="px-3 py-1.5 rounded-full text-sm font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              Relax &amp; Play
            </Link>
          </nav>
        </div>

        <div className="hidden md:block flex-1 max-w-sm">
          <GameSearch compact placeholder="What do you feel like playing?" />
        </div>

        <div className="hidden md:flex items-center gap-2">
          {user ? (
            <>
              {user.role === 'admin' && (
                <Link href="/admin">
                  <Button variant="outline" size="sm">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Admin
                  </Button>
                </Link>
              )}
              <Link href="/profile">
                <Button variant="secondary" size="sm">
                  <User className="w-3.5 h-3.5 text-violet-600" />
                  {user.username}
                </Button>
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void logout()}
                aria-label="Logout"
                title="Logout"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Login
                </Button>
              </Link>
              <Link href="/register">
                <Button variant="primary" size="sm">
                  Register
                </Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-violet-50"
          onClick={() => setMobileOpen((o) => !o)}
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#EAE4FA] bg-white px-4 py-4 space-y-3">
          <GameSearch compact placeholder="What do you feel like playing?" />
          <div className="flex flex-col gap-1">
            <Link href="/" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-violet-50">
              Home
            </Link>
            <Link href="/games" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-violet-50">
              All Games
            </Link>
            <Link href="/#categories" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-violet-50">
              Categories
            </Link>
            <Link href="/category/multiplayer" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-violet-50">
              Multiplayer
            </Link>
            <Link href="/#relax-and-play" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-xl text-sm font-semibold text-emerald-700 hover:bg-emerald-50">
              Relax &amp; Play
            </Link>
            {user ? (
              <>
                <Link href="/profile" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-xl text-sm font-semibold text-violet-700 hover:bg-violet-50">
                  Profile ({user.username})
                </Link>
                {user.role === 'admin' && (
                  <Link href="/admin" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-xl text-sm font-semibold text-emerald-700 hover:bg-emerald-50">
                    Admin Console
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    void logout();
                    setMobileOpen(false);
                  }}
                  className="text-left px-3 py-2 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Logout
                </button>
              </>
            ) : (
              <div className="flex gap-2 pt-2">
                <Link href="/login" onClick={() => setMobileOpen(false)} className="flex-1">
                  <Button variant="secondary" className="w-full">Login</Button>
                </Link>
                <Link href="/register" onClick={() => setMobileOpen(false)} className="flex-1">
                  <Button variant="primary" className="w-full">Register</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
