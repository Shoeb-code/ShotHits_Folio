import { notFound } from 'next/navigation';
import React from 'react';
import { GameDetailsClient } from '@/components/GameDetailsClient';
import { fetchGameBySlugSafe } from '@/lib/api-client';

export const dynamic = 'force-dynamic';

export default async function GameDetailsPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await fetchGameBySlugSafe(slug);
  if (!data) {
    notFound();
  }

  return <GameDetailsClient game={data.game} similar={data.similar} />;
}
