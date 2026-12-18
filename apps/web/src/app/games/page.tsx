'use client';

import type { CategorySummary, GameRegistryEntry } from '@playgrid/shared-types';
import { Button, Input } from '@playgrid/ui';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react';
import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { GameCard } from '@/components/GameCard';
import { apiFetch } from '@/lib/api-client';

function GamesDiscoveryContent() {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [category, setCategory] = useState(searchParams.get('category') ?? 'all');
  const [playerMode, setPlayerMode] = useState<'all' | 'singleplayer' | 'multiplayer'>(
    (searchParams.get('playerMode') as 'all' | 'singleplayer' | 'multiplayer') ?? 'all'
  );
  const [gameType, setGameType] = useState<'all' | '2d' | '3d'>(
    (searchParams.get('gameType') as 'all' | '2d' | '3d') ?? 'all'
  );
  const [sort, setSort] = useState<'popular' | 'recent' | 'most_played' | 'rating'>(
    (searchParams.get('sort') as 'popular' | 'recent' | 'most_played' | 'rating') ?? 'popular'
  );
  const [page, setPage] = useState(1);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearch(q);
  }, [searchParams]);

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<{ categories: CategorySummary[] }>('/api/categories'),
  });

  const gamesQuery = useQuery({
    queryKey: ['games-discovery', search, category, playerMode, gameType, sort, page],
    queryFn: () => {
      const params = new URLSearchParams({
        sort,
        page: String(page),
        limit: '12',
      });
      if (search.trim()) params.set('search', search.trim());
      if (category !== 'all') params.set('category', category);
      if (playerMode !== 'all') params.set('playerMode', playerMode);
      if (gameType !== 'all') params.set('gameType', gameType);
      return apiFetch<{
        items: GameRegistryEntry[];
        total: number;
        page: number;
        totalPages: number;
      }>(`/api/games?${params.toString()}`);
    },
  });

  const items = gamesQuery.data?.items ?? [];
  const totalPages = gamesQuery.data?.totalPages ?? 1;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-extrabold text-[#1E1B4B] tracking-tight">Discover Games</h1>
          <p className="text-sm text-slate-600">
            Filter instant 3D Babylon.js titles, real-time Colyseus multiplayer arenas, and HTML5 classics.
          </p>
        </div>
        <div className="text-xs text-slate-400">
          {gamesQuery.data ? `${gamesQuery.data.total} games found` : 'Loading catalog...'}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-3xl bg-white border border-[#E7E1FA] shadow-sm p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by title, genre, or keyword..."
            className="pl-10"
          />
        </div>

        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by category"
          className="h-11 px-3 rounded-2xl bg-[#F8F6FF] border border-[#DFD8F7] text-sm text-[#1E1B4B] focus:outline-none focus:border-violet-400"
        >
          <option value="all">All Categories</option>
          {(categoriesQuery.data?.categories ?? []).map((cat) => (
            <option key={cat.id} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <select
            value={playerMode}
            onChange={(e) => {
              setPlayerMode(e.target.value as 'all' | 'singleplayer' | 'multiplayer');
              setPage(1);
            }}
            aria-label="Filter by player mode"
            className="flex-1 h-11 px-2.5 rounded-2xl bg-[#F8F6FF] border border-[#DFD8F7] text-sm text-[#1E1B4B]"
          >
            <option value="all">All Modes</option>
            <option value="singleplayer">Single-Player</option>
            <option value="multiplayer">Multiplayer</option>
          </select>

          <select
            value={gameType}
            onChange={(e) => {
              setGameType(e.target.value as 'all' | '2d' | '3d');
              setPage(1);
            }}
            aria-label="Filter by dimension"
            className="w-24 h-11 px-2.5 rounded-2xl bg-[#F8F6FF] border border-[#DFD8F7] text-sm text-[#1E1B4B]"
          >
            <option value="all">2D/3D</option>
            <option value="3d">3D</option>
            <option value="2d">2D</option>
          </select>
        </div>

        <select
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as 'popular' | 'recent' | 'most_played' | 'rating');
            setPage(1);
          }}
          aria-label="Sort games"
          className="h-11 px-3 rounded-2xl bg-[#F8F6FF] border border-[#DFD8F7] text-sm text-[#1E1B4B]"
        >
          <option value="popular">Sort: Popular</option>
          <option value="most_played">Sort: Most Played</option>
          <option value="recent">Sort: Recently Added</option>
          <option value="rating">Sort: Highest Rated</option>
        </select>
      </div>

      {/* Results Grid */}
      {gamesQuery.isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-64 rounded-3xl bg-white/70 animate-pulse border border-[#E7E1FA]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#E7E1FA] p-12 text-center space-y-3">
          <SlidersHorizontal className="w-8 h-8 text-violet-400 mx-auto" />
          <h3 className="text-lg font-bold text-[#1E1B4B]">No matching games found</h3>
          <p className="text-sm text-slate-500">Try clearing filters or searching another genre.</p>
          <Button
            variant="secondary"
            onClick={() => {
              setSearch('');
              setCategory('all');
              setPlayerMode('all');
              setGameType('all');
              setPage(1);
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-4">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs text-slate-400">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

export default function GamesPage() {
  return (
    <Suspense fallback={<div className="max-w-7xl mx-auto px-6 py-12 text-slate-400">Loading discovery...</div>}>
      <GamesDiscoveryContent />
    </Suspense>
  );
}
