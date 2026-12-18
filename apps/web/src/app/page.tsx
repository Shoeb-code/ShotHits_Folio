import React from 'react';
import { HomeClient } from '@/components/HomeClient';
import { fetchCategoriesSafe, fetchGamesSafe, fetchLeaderboardSafe } from '@/lib/api-client';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [gamesRes, categories, leaderboard] = await Promise.all([
    fetchGamesSafe('limit=40'),
    fetchCategoriesSafe(),
    fetchLeaderboardSafe('global', undefined, 10),
  ]);

  return (
    <HomeClient
      games={gamesRes.items}
      categories={categories}
      leaderboard={leaderboard}
    />
  );
}
