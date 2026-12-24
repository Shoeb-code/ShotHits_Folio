'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { useRouter } from 'next/navigation';
import React from 'react';
import { GameCard } from '@/components/GameCard';
import { GamePlayerClient } from '@/components/GamePlayerClient';

export function MarbleRushExperience({
  game,
  similar,
}: {
  game: GameRegistryEntry;
  similar: GameRegistryEntry[];
}) {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[#060C18] text-slate-100">
      <div className="mx-auto max-w-[1440px] px-2 py-3 sm:px-5 sm:py-5 space-y-8">
        <section aria-label="Marble Rush 3D Arena">
          <GamePlayerClient game={game} onExit={() => router.push('/games')} />
        </section>

        {similar.length > 0 && (
          <section className="px-1 pb-6 space-y-4">
            <h2 className="text-lg font-black text-slate-100">More 3D Games</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {similar.slice(0, 4).map((item) => (
                <GameCard key={item.id} game={item} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
