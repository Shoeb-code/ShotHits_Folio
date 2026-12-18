'use client';

import { Badge, Button, SurfaceCard } from '@playgrid/ui';
import { useQuery } from '@tanstack/react-query';
import { Award, Clock, Gamepad2, Heart, Swords, Trophy, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect } from 'react';
import { GameCard } from '@/components/GameCard';
import { apiFetch, type ProfilePayload } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
}

export default function ProfilePage() {
  const router = useRouter();
  const { user, token, initialized } = useAuthStore();

  useEffect(() => {
    if (initialized && !user) {
      router.replace('/login?redirect=/profile');
    }
  }, [initialized, user, router]);

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => apiFetch<ProfilePayload>('/api/profile', { token }),
    enabled: Boolean(user && token),
  });

  if (!user) {
    return <div className="max-w-7xl mx-auto px-6 py-16 text-center text-slate-400">Checking session...</div>;
  }

  const data = profileQuery.data;
  const profileUser = data?.user ?? user;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      {/* Header Banner */}
      <SurfaceCard className="p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center">
            <User className="w-8 h-8 text-indigo-300" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-extrabold text-[#1E1B4B]">{profileUser.displayName}</h1>
              <Badge variant={profileUser.role === 'admin' ? 'emerald' : 'accent'} className="uppercase">
                {profileUser.role}
              </Badge>
            </div>
            <p className="text-sm text-slate-400">@{profileUser.username} · {profileUser.email}</p>
          </div>
        </div>
        <div className="flex gap-2.5">
          <Link href="/games">
            <Button>Play Games</Button>
          </Link>
          {profileUser.role === 'admin' && (
            <Link href="/admin">
              <Button variant="secondary">Admin Console</Button>
            </Link>
          )}
        </div>
      </SurfaceCard>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SurfaceCard className="p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Gamepad2 className="w-4 h-4 text-indigo-400" />
            Games Played
          </div>
          <div className="text-2xl font-extrabold text-[#1E1B4B]">{profileUser.stats.gamesPlayed}</div>
        </SurfaceCard>
        <SurfaceCard className="p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Clock className="w-4 h-4 text-sky-400" />
            Total Playtime
          </div>
          <div className="text-2xl font-extrabold text-[#1E1B4B]">
            {formatDuration(profileUser.stats.totalPlaytimeSeconds)}
          </div>
        </SurfaceCard>
        <SurfaceCard className="p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Swords className="w-4 h-4 text-emerald-400" />
            Multiplayer Record
          </div>
          <div className="text-2xl font-extrabold text-[#1E1B4B]">
            {profileUser.stats.multiplayerWins}W / {profileUser.stats.multiplayerMatches}M
          </div>
        </SurfaceCard>
        <SurfaceCard className="p-5 space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Trophy className="w-4 h-4 text-amber-400" />
            Best Score
          </div>
          <div className="text-2xl font-extrabold text-[#1E1B4B] font-mono">
            {profileUser.stats.bestScore.toLocaleString()}
          </div>
        </SurfaceCard>
      </div>

      {/* Achievements & Best Scores */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SurfaceCard className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold text-[#1E1B4B]">Achievements</h2>
          </div>
          <div className="space-y-3">
            {(data?.achievements ?? []).map((ach) => (
              <div
                key={ach.id}
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                  ach.unlockedAt
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-[#F8F6FF] border-[#E7E1FA] opacity-70'
                }`}
              >
                <div>
                  <div className="text-sm font-bold text-[#1E1B4B]">{ach.title}</div>
                  <div className="text-xs text-slate-500">{ach.description}</div>
                </div>
                <Badge variant={ach.unlockedAt ? 'emerald' : 'default'}>
                  {ach.unlockedAt ? `+${ach.points} pts` : 'Locked'}
                </Badge>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard className="p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-indigo-400" />
            <h2 className="text-lg font-bold text-[#1E1B4B]">Personal Best Scores</h2>
          </div>
          <div className="space-y-2.5">
            {(data?.bestScores ?? []).map((s) => (
              <Link
                key={s.gameId}
                href={`/games/${s.gameSlug}`}
                className="flex items-center justify-between p-3.5 rounded-2xl bg-[#F8F6FF] border border-[#E7E1FA] hover:border-violet-300"
              >
                <span className="text-sm font-semibold text-[#1E1B4B]">{s.gameTitle}</span>
                <span className="font-mono font-bold text-violet-700">{s.score.toLocaleString()}</span>
              </Link>
            ))}
            {(!data || data.bestScores.length === 0) && (
              <p className="text-sm text-slate-500">Play a game while signed in to record your best scores.</p>
            )}
          </div>
        </SurfaceCard>
      </div>

      {/* Favorite Games */}
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <Heart className="w-5 h-5 text-rose-400" />
          <h2 className="text-xl font-extrabold text-[#1E1B4B]">Favorite Games</h2>
        </div>
        {(data?.favorites ?? []).length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {data!.favorites.map((g) => (
              <GameCard key={g.id} game={g} />
            ))}
          </div>
        ) : (
          <SurfaceCard className="p-6 text-sm text-slate-400">
            No favorites saved yet. Click the heart icon on any game page to save it here.
          </SurfaceCard>
        )}
      </section>

      {/* Recent Sessions */}
      <SurfaceCard className="p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#1E1B4B]">Recent Gaming History</h2>
        <div className="space-y-2.5">
          {(data?.recentSessions ?? []).map((sess) => (
            <div
              key={sess.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-[#F8F6FF] border border-[#E7E1FA] text-sm"
            >
              <Link href={`/play/${sess.gameSlug}`} className="font-semibold text-[#1E1B4B] hover:text-violet-700">
                {sess.gameTitle}
              </Link>
              <div className="flex items-center gap-4 text-xs text-slate-500">
                <span>Duration: {sess.durationSeconds}s</span>
                {typeof sess.score === 'number' && (
                  <span className="font-mono font-bold text-violet-700">Score: {sess.score.toLocaleString()}</span>
                )}
                <span>{new Date(sess.startedAt).toLocaleDateString()}</span>
              </div>
            </div>
          ))}
          {(!data || data.recentSessions.length === 0) && (
            <p className="text-sm text-slate-500">No recent sessions recorded yet.</p>
          )}
        </div>
      </SurfaceCard>
    </div>
  );
}
