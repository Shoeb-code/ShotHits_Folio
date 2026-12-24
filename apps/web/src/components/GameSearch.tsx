'use client';

import type { CategorySummary, GameRegistryEntry } from '@playgrid/shared-types';
import { Clock, Gamepad2, Search, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useRef, useState } from 'react';
import { GameThumbnailImage } from '@/components/GameThumbnailImage';
import { fetchGamesSafe } from '@/lib/api-client';

const RECENT_KEY = 'playgrid-recent-searches';

export function GameSearch({
  categories = [],
  placeholder = 'What do you feel like playing?',
  compact = false,
  variant = 'nav',
  autoFocus = false,
  onNavigate,
}: {
  categories?: CategorySummary[];
  placeholder?: string;
  compact?: boolean;
  variant?: 'nav' | 'hero';
  autoFocus?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<GameRegistryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentSearches(parsed.slice(0, 5));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetchGamesSafe(`search=${encodeURIComponent(trimmed)}&limit=6`);
        setSuggestions(res.items);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [query]);

  const matchingCategories = query.trim()
    ? categories.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 3)
    : [];

  const saveRecent = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const updated = [clean, ...recentSearches.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
    setRecentSearches(updated);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  };

  const navigateSearch = (term: string) => {
    const clean = term.trim();
    setOpen(false);
    onNavigate?.();
    if (!clean) {
      router.push('/games');
      return;
    }
    saveRecent(clean);
    router.push(`/games?search=${encodeURIComponent(clean)}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      saveRecent(suggestions[activeIndex].title);
      setOpen(false);
      onNavigate?.();
      router.push(`/games/${suggestions[activeIndex].slug}`);
      return;
    }
    navigateSearch(query);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      inputRef.current?.blur();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => Math.min(suggestions.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(-1, prev - 1));
    }
  };

  const isHero = variant === 'hero';

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} role="search" className="relative">
        <Search
          className={`text-[#0284C7] absolute top-1/2 -translate-y-1/2 pointer-events-none ${
            compact ? 'w-4 h-4 left-3.5' : 'w-5 h-5 left-4'
          }`}
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(-1);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          aria-expanded={open}
          aria-autocomplete="list"
          className={
            isHero
              ? 'w-full h-14 pl-12 pr-28 text-base rounded-2xl bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 shadow-[0_6px_20px_-8px_rgba(15,23,42,0.12)] focus:outline-none focus:border-[#0284C7] focus:ring-4 focus:ring-[#E0F2FE] transition-all'
              : `w-full rounded-xl bg-[#F8FAFC] border border-slate-200 text-slate-900 placeholder:text-slate-400 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] focus:bg-white focus:outline-none focus:border-[#0284C7] focus:ring-4 focus:ring-[#E0F2FE] transition-all ${
                  compact ? 'h-10 pl-10 pr-9 text-sm' : 'h-12 pl-12 pr-24 text-sm'
                }`
          }
        />

        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSuggestions([]);
              setActiveIndex(-1);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className={`absolute top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer ${
              compact ? 'right-2.5' : isHero ? 'right-24' : 'right-20'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {!compact && (
          <button
            type="submit"
            className={
              isHero
                ? 'absolute right-2 top-1/2 -translate-y-1/2 h-10 px-5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer'
                : 'absolute right-1.5 top-1/2 -translate-y-1/2 h-9 px-3.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer'
            }
          >
            Search
          </button>
        )}
      </form>

      {open && (
        <div
          className={`absolute left-0 right-0 mt-2 bg-white shadow-[0_20px_44px_-12px_rgba(15,23,42,0.18)] overflow-hidden z-50 rounded-2xl border border-slate-200 ${
            isHero ? '' : 'ring-1 ring-[#BAE6FD]/50'
          }`}
        >
          {query.trim() ? (
            <div className="p-2 space-y-1">
              {loading && (
                <div className="px-4 py-3 text-xs text-slate-500">Finding fun games...</div>
              )}

              {!loading && matchingCategories.length > 0 && (
                <div className="px-3 py-1.5 flex flex-wrap gap-1.5 border-b border-slate-100">
                  {matchingCategories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/category/${cat.slug}`}
                      onClick={() => {
                        setOpen(false);
                        onNavigate?.();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] text-[#0369A1] text-xs font-bold hover:bg-[#E0F2FE]"
                    >
                      <Sparkles className="w-3 h-3 text-[#0284C7]" />
                      {cat.name}
                    </Link>
                  ))}
                </div>
              )}

              {!loading &&
                suggestions.map((game, idx) => (
                  <Link
                    key={game.id}
                    href={`/games/${game.slug}`}
                    onClick={() => {
                      saveRecent(game.title);
                      setOpen(false);
                      onNavigate?.();
                    }}
                    className={`flex items-center gap-3 px-3 py-2 rounded-xl transition-colors ${
                      idx === activeIndex ? 'bg-[#F0F9FF]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-12 h-8 rounded-lg overflow-hidden shrink-0 bg-[#F0F9FF]">
                      <GameThumbnailImage
                        src={game.thumbnail}
                        slug={game.slug}
                        title={game.title}
                        primaryCategory={game.primaryCategory}
                        gameType={game.gameType}
                        alt={game.title}
                        compact
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-900 truncate">{game.title}</div>
                      <div className="text-xs text-slate-500 capitalize">
                        {game.primaryCategory.replace('-', ' ')} · {game.gameType.toUpperCase()}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#0284C7] px-2.5 py-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD]">
                      Play
                    </span>
                  </Link>
                ))}

              {!loading && suggestions.length === 0 && matchingCategories.length === 0 && (
                <div className="px-4 py-4 text-sm text-slate-500 flex items-center justify-between">
                  <span>No exact match for &ldquo;{query}&rdquo;</span>
                  <Link
                    href="/games"
                    onClick={() => {
                      setOpen(false);
                      onNavigate?.();
                    }}
                    className="text-xs font-bold text-[#0284C7] hover:underline"
                  >
                    Browse all games →
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 space-y-2.5">
              {recentSearches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Recently Searched
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => navigateSearch(term)}
                        className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-[#E0F2FE] text-xs font-semibold text-slate-700 hover:text-[#0369A1] transition-colors cursor-pointer"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Gamepad2 className="w-3.5 h-3.5 text-[#0284C7]" />
                  Quick Moods
                </div>
                <div className="flex flex-wrap gap-1.5 px-2 pb-1">
                  {['Racing', 'Puzzle', 'Multiplayer', '3D Games', 'Casual'].map((mood) => (
                    <button
                      key={mood}
                      type="button"
                      onClick={() => navigateSearch(mood)}
                      className="px-3 py-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD]/80 hover:bg-[#E0F2FE] text-xs font-bold text-[#0369A1] transition-colors cursor-pointer"
                    >
                      {mood}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
