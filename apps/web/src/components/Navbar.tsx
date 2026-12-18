'use client';

import { Button } from '@playgrid/ui';
import { Gamepad2, LogOut, Menu, Search, ShieldCheck, Trophy, User, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';

export function Navbar() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, logout } = useAuthStore();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/games?search=${encodeURIComponent(q)}` : '/games');
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0A0D14]/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center group-hover:bg-indigo-500/25 transition-colors">
              <Gamepad2 className="w-5 h-5 text-indigo-400" />
            </div>
            <span className="text-lg font-bold tracking-tight text-white">
              Play<span className="text-indigo-400">Grid</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            <Link
              href="/games"
              className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
            >
              Discover
            </Link>
            <Link
              href="/category/3d-games"
              className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
            >
              3D Games
            </Link>
            <Link
              href="/category/multiplayer"
              className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
            >
              Multiplayer
            </Link>
            <Link
              href="/leaderboards"
              className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors inline-flex items-center gap-1.5"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              Leaderboards
            </Link>
          </nav>
        </div>

        <form onSubmit={handleSearch} className="hidden sm:flex flex-1 max-w-md relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search games, 3D racers, multiplayer..."
            className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#121621] border border-white/10 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-indigo-400/60"
          />
        </form>

        <div className="hidden md:flex items-center gap-2.5">
          {user ? (
            <>
              {user.role === 'admin' && (
                <Link href="/admin">
                  <Button variant="outline" size="sm">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Admin
                  </Button>
                </Link>
              )}
              <Link href="/profile">
                <Button variant="secondary" size="sm">
                  <User className="w-3.5 h-3.5 text-indigo-400" />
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
                  Log in
                </Button>
              </Link>
              <Link href="/register">
                <Button variant="primary" size="sm">
                  Create Account
                </Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="md:hidden p-2 rounded-lg text-slate-300 hover:bg-white/5"
          onClick={() => setMobileOpen((o) => !o)}
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-white/[0.08] bg-[#0D111A] px-4 py-4 space-y-3">
          <form onSubmit={handleSearch} className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search games..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-[#121621] border border-white/10 text-sm text-slate-100"
            />
          </form>
          <div className="flex flex-col gap-1">
            <Link href="/games" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-white/5">
              All Games
            </Link>
            <Link href="/category/3d-games" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-white/5">
              3D Games
            </Link>
            <Link href="/category/multiplayer" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-white/5">
              Multiplayer
            </Link>
            <Link href="/leaderboards" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-white/5">
              Leaderboards
            </Link>
            {user ? (
              <>
                <Link href="/profile" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg text-sm text-indigo-300 hover:bg-white/5">
                  Profile ({user.username})
                </Link>
                {user.role === 'admin' && (
                  <Link href="/admin" onClick={() => setMobileOpen(false)} className="px-3 py-2 rounded-lg text-sm text-emerald-300 hover:bg-white/5">
                    Admin Console
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    void logout();
                    setMobileOpen(false);
                  }}
                  className="text-left px-3 py-2 rounded-lg text-sm text-rose-400 hover:bg-white/5"
                >
                  Logout
                </button>
              </>
            ) : (
              <div className="flex gap-2 pt-2">
                <Link href="/login" onClick={() => setMobileOpen(false)} className="flex-1">
                  <Button variant="secondary" className="w-full">Log in</Button>
                </Link>
                <Link href="/register" onClick={() => setMobileOpen(false)} className="flex-1">
                  <Button variant="primary" className="w-full">Sign Up</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
