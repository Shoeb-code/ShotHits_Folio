import Link from 'next/link';
import { notFound } from 'next/navigation';
import React from 'react';
import { GameCard } from '@/components/GameCard';
import { fetchCategoriesSafe, fetchGamesSafe } from '@/lib/api-client';

export const dynamic = 'force-dynamic';

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [categories, gamesRes] = await Promise.all([
    fetchCategoriesSafe(),
    fetchGamesSafe(`category=${encodeURIComponent(slug)}&limit=40`),
  ]);

  const category = categories.find((c) => c.slug === slug);
  if (!category) {
    notFound();
  }

  const filteredGames = gamesRes.items.filter((g) => g.categories.includes(slug));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {categories.map((c) => (
          <Link
            key={c.id}
            href={`/category/${c.slug}`}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium border shrink-0 transition-colors ${
              c.slug === slug
                ? 'bg-indigo-500 text-white border-indigo-400'
                : 'bg-[#121621] text-slate-300 border-white/[0.08] hover:text-white'
            }`}
          >
            {c.name}
          </Link>
        ))}
      </div>

      <div className="rounded-3xl bg-gradient-to-r from-[#141928] to-[#111521] border border-white/[0.08] p-7 space-y-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
          Category Collection
        </span>
        <h1 className="text-3xl font-extrabold text-white">{category.name}</h1>
        <p className="text-sm text-slate-400 max-w-2xl">{category.description}</p>
      </div>

      {filteredGames.length === 0 ? (
        <div className="rounded-2xl bg-[#121621] border border-white/[0.08] p-12 text-center text-slate-400">
          No published games in this category yet. Check back soon or explore{' '}
          <Link href="/games" className="text-indigo-400 underline">
            all games
          </Link>
          .
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredGames.map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
        </div>
      )}
    </div>
  );
}
