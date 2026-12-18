'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronDown,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { GameSearch } from '@/components/GameSearch';
import { useAuthStore } from '@/store/useAuthStore';

interface NavItem {
  id: string;
  label: string;
  href: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', href: '/' },
  { id: 'games', label: 'All Games', href: '/games' },
  { id: 'categories', label: 'Categories', href: '/#categories' },
  { id: 'multiplayer', label: 'Multiplayer', href: '/category/multiplayer' },
  { id: 'relax', label: 'Relax & Play', href: '/#relax-and-play' },
];

function BrandEmblem() {
  return (
    <div className="relative w-9 h-9 rounded-xl bg-[#0284C7] flex items-center justify-center shadow-[0_8px_16px_-6px_rgba(2,132,199,0.55),inset_0_1.5px_0_rgba(255,255,255,0.38),inset_0_-2.5px_0_rgba(3,105,161,0.5)] group-hover:-translate-y-0.5 group-hover:bg-[#0369A1] transition-all duration-200">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="w-5 h-5"
      >
        <rect
          x="3"
          y="6.5"
          width="18"
          height="11.5"
          rx="4.25"
          fill="#FFFFFF"
        />
        <rect
          x="6.5"
          y="10.25"
          width="4.5"
          height="1.6"
          rx="0.8"
          fill="#0284C7"
        />
        <rect
          x="7.95"
          y="8.8"
          width="1.6"
          height="4.5"
          rx="0.8"
          fill="#0284C7"
        />
        <circle cx="15.75" cy="10.25" r="1.15" fill="#0284C7" />
        <circle cx="17.75" cy="12.5" r="1.15" fill="#38BDF8" />
        <path
          d="M8 6.5V5.25C8 4.56 8.56 4 9.25 4H14.75C15.44 4 16 4.56 16 5.25V6.5"
          stroke="#BAE6FD"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function Navbar() {
  const pathname = usePathname() || '/';
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { user, logout } = useAuthStore();

  const [scrolled, setScrolled] = useState(false);
  const [activeHash, setActiveHash] = useState('');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [desktopSearchOpen, setDesktopSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const searchPanelRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 14);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const syncHash = () => {
      setActiveHash(window.location.hash || '');
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, [pathname]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchPanelRef.current && !searchPanelRef.current.contains(target)) {
        setDesktopSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDesktopSearchOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
        setMobileSearchOpen(false);
      }
      if (
        (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement | null)?.tagName || '')
      ) {
        if (window.innerWidth >= 1024) {
          e.preventDefault();
          setDesktopSearchOpen(true);
          setProfileOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
    setProfileOpen(false);
    setDesktopSearchOpen(false);
  }, [pathname]);

  const isNavActive = (item: NavItem): boolean => {
    if (item.id === 'home') {
      return pathname === '/' && activeHash !== '#categories' && activeHash !== '#relax-and-play';
    }
    if (item.id === 'games') {
      return pathname.startsWith('/games');
    }
    if (item.id === 'categories') {
      return (
        (pathname === '/' && activeHash === '#categories') ||
        (pathname.startsWith('/category/') && pathname !== '/category/multiplayer')
      );
    }
    if (item.id === 'multiplayer') {
      return pathname === '/category/multiplayer';
    }
    if (item.id === 'relax') {
      return pathname === '/' && activeHash === '#relax-and-play';
    }
    return false;
  };

  const handleNavClick = (item: NavItem) => {
    if (item.href === '/#categories') setActiveHash('#categories');
    else if (item.href === '/#relax-and-play') setActiveHash('#relax-and-play');
    else if (item.href === '/') setActiveHash('');
    setMobileMenuOpen(false);
  };

  const userInitial = (user?.displayName || user?.username || 'P').charAt(0).toUpperCase();

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-300 ${
        scrolled
          ? 'bg-white/95 border-b border-[#BAE6FD]/90 shadow-[0_14px_34px_-16px_rgba(15,23,42,0.14),0_2px_8px_rgba(2,132,199,0.06)]'
          : 'bg-white border-b border-slate-200/85 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.09)]'
      }`}
    >
      {/* Subtle 3D top specular highlight */}
      <div
        aria-hidden="true"
        className="h-[2px] w-full bg-gradient-to-r from-[#E0F2FE] via-[#0284C7] to-[#E0F2FE] opacity-75"
      />

      <div
        className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 transition-[height] duration-300 ${
          scrolled ? 'h-14' : 'h-[68px]'
        }`}
      >
        {/* Left: Brand Identity */}
        <Link
          href="/"
          onClick={() => setActiveHash('')}
          className="flex items-center gap-2.5 group shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] rounded-xl pr-1"
        >
          <BrandEmblem />
          <div className="flex items-baseline gap-0.5">
            <span className="text-lg font-black tracking-tight text-slate-900">Play</span>
            <span className="text-lg font-black tracking-tight text-[#0284C7]">Grid</span>
          </div>
        </Link>

        {/* Center: Primary Navigation */}
        <nav
          aria-label="Primary Navigation"
          onMouseLeave={() => setHoveredId(null)}
          className="hidden lg:flex items-center gap-1 bg-[#F8FAFC] border border-slate-200/80 rounded-2xl p-1 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)]"
        >
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(item);
            const hovered = hoveredId === item.id;
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => handleNavClick(item)}
                onMouseEnter={() => setHoveredId(item.id)}
                className={`relative px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] ${
                  active
                    ? 'text-[#0284C7] font-bold'
                    : hovered
                    ? 'text-[#0369A1]'
                    : 'text-slate-600'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : 'navbar-active-surface'}
                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-white border border-[#BAE6FD] shadow-[0_2px_8px_-2px_rgba(2,132,199,0.16)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
                {!active && hovered && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : 'navbar-hover-underline'}
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute left-3.5 right-3.5 bottom-1 h-[2px] rounded-full bg-[#7DD3FC]"
                  />
                )}
                {active && (
                  <motion.span
                    layoutId={prefersReducedMotion ? undefined : 'navbar-active-underline'}
                    transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                    className="absolute left-3.5 right-3.5 bottom-1 h-[2px] rounded-full bg-[#0284C7]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: Desktop Search + Auth Actions */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          {/* Expandable Desktop Search */}
          <div ref={searchPanelRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setDesktopSearchOpen((o) => !o);
                setProfileOpen(false);
              }}
              aria-expanded={desktopSearchOpen}
              aria-label="Search games"
              className={`inline-flex items-center gap-2 h-10 px-3 rounded-xl border text-sm font-semibold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] ${
                desktopSearchOpen
                  ? 'bg-[#F0F9FF] border-[#7DD3FC] text-[#0284C7] shadow-sm'
                  : 'bg-[#F8FAFC] border-slate-200 text-slate-600 hover:border-[#BAE6FD] hover:bg-white hover:text-[#0284C7] shadow-[0_2px_6px_-2px_rgba(15,23,42,0.06)]'
              }`}
            >
              <Search className="w-4 h-4 text-[#0284C7]" />
              <span className="hidden xl:inline">Search</span>
              <kbd className="hidden xl:inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold text-slate-400 bg-white border border-slate-200 rounded-md">
                /
              </kbd>
            </button>

            <AnimatePresence>
              {desktopSearchOpen && (
                <motion.div
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="absolute right-0 top-full mt-2.5 w-[360px] xl:w-[400px] p-2 rounded-2xl bg-white border border-[#BAE6FD] shadow-[0_24px_48px_-14px_rgba(15,23,42,0.2)] z-50"
                >
                  <GameSearch
                    autoFocus
                    variant="nav"
                    placeholder="What do you feel like playing?"
                    onNavigate={() => setDesktopSearchOpen(false)}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="w-px h-5 bg-slate-200" aria-hidden="true" />

          {user ? (
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setDesktopSearchOpen(false);
                }}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-2 h-10 pl-1.5 pr-3 rounded-xl bg-white border border-slate-200 hover:border-[#7DD3FC] shadow-[0_4px_10px_-4px_rgba(15,23,42,0.08)] hover:shadow-[0_8px_16px_-6px_rgba(2,132,199,0.2)] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.username}
                    className="w-7 h-7 rounded-lg object-cover border border-[#BAE6FD]"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-lg bg-[#E0F2FE] border border-[#BAE6FD] text-[#0284C7] font-black text-xs flex items-center justify-center">
                    {userInitial}
                  </span>
                )}
                <span className="text-sm font-bold text-slate-800 max-w-[110px] truncate">
                  {user.username}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                    profileOpen ? 'rotate-180 text-[#0284C7]' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    role="menu"
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-full mt-2.5 w-60 rounded-2xl bg-white border border-slate-200 shadow-[0_22px_44px_-12px_rgba(15,23,42,0.18)] overflow-hidden z-50 p-1.5"
                  >
                    <div className="px-3 py-2.5 border-b border-slate-100 mb-1">
                      <p className="text-sm font-extrabold text-slate-900 truncate">
                        {user.displayName || user.username}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{user.email}</p>
                    </div>

                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[#F0F9FF] hover:text-[#0284C7] transition-colors"
                    >
                      <UserIcon className="w-4 h-4 text-[#0284C7]" />
                      My Profile
                    </Link>

                    <Link
                      href="/leaderboards"
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-[#F0F9FF] hover:text-[#0284C7] transition-colors"
                    >
                      <Trophy className="w-4 h-4 text-[#0284C7]" />
                      Leaderboards
                    </Link>

                    {user.role === 'admin' && (
                      <Link
                        href="/admin"
                        role="menuitem"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-[#0369A1] bg-[#F0F9FF]/70 hover:bg-[#E0F2FE] transition-colors"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
                        Admin Console
                      </Link>
                    )}

                    <div className="border-t border-slate-100 mt-1 pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileOpen(false);
                          void logout();
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer text-left"
                      >
                        <LogOut className="w-4 h-4 text-slate-400" />
                        Logout
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="h-10 px-3.5 rounded-xl inline-flex items-center justify-center text-sm font-bold text-slate-700 hover:text-[#0284C7] hover:bg-[#F0F9FF] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7]"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="h-10 px-4 rounded-xl inline-flex items-center justify-center bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-extrabold shadow-[0_8px_18px_-6px_rgba(2,132,199,0.55),inset_0_1px_0_rgba(255,255,255,0.28)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] focus-visible:ring-offset-2"
              >
                Register
              </Link>
            </div>
          )}
        </div>

        {/* Mobile / Tablet Right Actions */}
        <div className="flex lg:hidden items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen((s) => !s);
              setMobileMenuOpen(false);
            }}
            aria-expanded={mobileSearchOpen}
            aria-label="Toggle search"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] ${
              mobileSearchOpen
                ? 'bg-[#F0F9FF] border-[#7DD3FC] text-[#0284C7]'
                : 'bg-[#F8FAFC] border-slate-200 text-slate-700 hover:border-[#BAE6FD] hover:text-[#0284C7]'
            }`}
          >
            <Search className="w-5 h-5" />
          </button>

          {user && (
            <Link
              href="/profile"
              aria-label={`Profile (${user.username})`}
              className="hidden sm:inline-flex items-center gap-1.5 h-10 px-2.5 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1] text-xs font-bold"
            >
              <span className="w-6 h-6 rounded-lg bg-[#0284C7] text-white flex items-center justify-center font-black">
                {userInitial}
              </span>
              <span className="max-w-[90px] truncate">{user.username}</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen((o) => !o);
              setMobileSearchOpen(false);
            }}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle Menu"
            className={`w-10 h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] ${
              mobileMenuOpen
                ? 'bg-[#0284C7] border-[#0284C7] text-white shadow-[0_6px_14px_-4px_rgba(2,132,199,0.5)]'
                : 'bg-white border-slate-200 text-slate-700 hover:border-[#BAE6FD] hover:text-[#0284C7]'
            }`}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Search Slide-Down Panel */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="lg:hidden border-t border-slate-200 bg-white overflow-visible"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3">
              <GameSearch
                autoFocus
                variant="nav"
                placeholder="What do you feel like playing?"
                onNavigate={() => setMobileSearchOpen(false)}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="lg:hidden border-t border-slate-200 bg-white shadow-[0_20px_40px_-16px_rgba(15,23,42,0.16)] overflow-hidden"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 space-y-4">
              <GameSearch
                compact
                variant="nav"
                placeholder="What do you feel like playing?"
                onNavigate={() => setMobileMenuOpen(false)}
              />

              <nav aria-label="Mobile Navigation" className="flex flex-col gap-1">
                {NAV_ITEMS.map((item) => {
                  const active = isNavActive(item);
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      onClick={() => handleNavClick(item)}
                      className={`flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold transition-colors ${
                        active
                          ? 'bg-[#F0F9FF] text-[#0284C7] border border-[#BAE6FD]'
                          : 'text-slate-700 hover:bg-slate-50 hover:text-[#0284C7]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {active && (
                        <span className="w-2 h-2 rounded-full bg-[#0284C7]" aria-hidden="true" />
                      )}
                    </Link>
                  );
                })}
              </nav>

              <div className="border-t border-slate-100 pt-3">
                {user ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200">
                      {user.avatarUrl ? (
                        <img
                          src={user.avatarUrl}
                          alt={user.username}
                          className="w-9 h-9 rounded-lg object-cover border border-[#BAE6FD]"
                        />
                      ) : (
                        <span className="w-9 h-9 rounded-lg bg-[#E0F2FE] border border-[#BAE6FD] text-[#0284C7] font-black text-sm flex items-center justify-center">
                          {userInitial}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-slate-900 truncate">
                          {user.displayName || user.username}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{user.email}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href="/profile"
                        onClick={() => setMobileMenuOpen(false)}
                        className="h-11 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1] text-sm font-bold flex items-center justify-center gap-2"
                      >
                        <UserIcon className="w-4 h-4" />
                        Profile
                      </Link>
                      {user.role === 'admin' ? (
                        <Link
                          href="/admin"
                          onClick={() => setMobileMenuOpen(false)}
                          className="h-11 rounded-xl bg-[#0284C7] text-white text-sm font-bold flex items-center justify-center gap-2"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          Admin
                        </Link>
                      ) : (
                        <Link
                          href="/leaderboards"
                          onClick={() => setMobileMenuOpen(false)}
                          className="h-11 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold flex items-center justify-center gap-2"
                        >
                          <Trophy className="w-4 h-4 text-[#0284C7]" />
                          Ranks
                        </Link>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        void logout();
                        setMobileMenuOpen(false);
                      }}
                      className="w-full h-11 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 text-slate-500" />
                      Logout
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="h-11 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm font-bold flex items-center justify-center hover:border-[#BAE6FD] hover:text-[#0284C7]"
                    >
                      Login
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className="h-11 rounded-xl bg-[#0284C7] text-white text-sm font-extrabold flex items-center justify-center shadow-[0_8px_16px_-6px_rgba(2,132,199,0.5)] hover:bg-[#0369A1]"
                    >
                      Register
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
