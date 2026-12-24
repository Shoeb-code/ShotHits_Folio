'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { useRouter } from 'next/navigation';
import React from 'react';
import { GameCard } from '@/components/GameCard';
import { GamePlayerClient } from '@/components/GamePlayerClient';

export function SnakeEvolutionExperience({
  game,
  similar,
}: {
  game: GameRegistryEntry;
  similar: GameRegistryEntry[];
}) {
  const router = useRouter();

  return (
    <div className="min-h-screen w-full" style={{ background: '#10182B' }}>
      <div className="mx-auto max-w-[1440px] px-2 py-3 sm:px-5 sm:py-5 space-y-8">
        <section aria-label="Snake Evolution 3D Arena">
          <GamePlayerClient game={game} onExit={() => router.push('/games')} />
        </section>

        {similar.length > 0 && (
          <section className="px-1 pb-6 space-y-4">
            <h2 className="text-lg font-black text-slate-100">More Arcade Games</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((item) => (
                <GameCard key={item.id} game={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
