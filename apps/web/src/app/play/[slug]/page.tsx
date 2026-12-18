import { notFound } from 'next/navigation';
import React, { Suspense } from 'react';
import { GamePlayerClient } from '@/components/GamePlayerClient';
import { fetchGameBySlugSafe } from '@/lib/api-client';

export const dynamic = 'force-dynamic';

export default async function PlayGamePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await fetchGameBySlugSafe(slug);
  if (!data) {
    notFound();
  }

  return (
    <Suspense fallback={<div className="max-w-7xl mx-auto px-6 py-12 text-slate-400">Loading player...</div>}>
      <GamePlayerClient game={data.game} />
    </Suspense>
  );
}
