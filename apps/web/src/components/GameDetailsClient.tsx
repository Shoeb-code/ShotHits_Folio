'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import { Badge, Button, Input, SurfaceCard } from '@playgrid/ui';
import { Box, Heart, Keyboard, Laptop, Play, Smartphone, Star, Tablet, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { GameCard } from '@/components/GameCard';
import { GameThumbnailImage } from '@/components/GameThumbnailImage';
import { ApexCircuitExperience } from '@/components/racing/ApexCircuitExperience';
import { StratosRunnerExperience } from '@/components/runner/StratosRunnerExperience';
import { HexGridVaultExperience } from '@/components/vault/HexGridVaultExperience';
import { RobotBalanceExperience } from '@/components/balance/RobotBalanceExperience';
import { MathBotRushExperience } from '@/components/mathbot/MathBotRushExperience';
import { MarbleRushExperience } from '@/components/marble/MarbleRushExperience';
import { TowerMasterExperience } from '@/components/tower/TowerMasterExperience';
import { SnakeEvolutionExperience } from '@/components/snake/SnakeEvolutionExperience';
import { WaterSortExperience } from '@/components/watersort/WaterSortExperience';
import { apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

export function GameDetailsClient({
  game,
  similar,
}: {
  game: GameRegistryEntry;
  similar: GameRegistryEntry[];
}) {
  const router = useRouter();
  const { user, token } = useAuthStore();
  const [roomCode, setRoomCode] = useState('');
  const [roomError, setRoomError] = useState('');
  const [favorited, setFavorited] = useState(false);
  const [favLoading, setFavLoading] = useState(false);

  if (game.slug === 'apex-circuit-3d') {
    return <ApexCircuitExperience game={game} similar={similar} />;
  }
  if (game.slug === 'stratos-runner-3d') {
    return <StratosRunnerExperience game={game} similar={similar} />;
  }
  if (game.slug === 'hexgrid-vault') {
    return <HexGridVaultExperience game={game} similar={similar} />;
  }
  if (game.slug === 'robot-balance-3d') {
    return <RobotBalanceExperience game={game} similar={similar} />;
  }
  if (game.slug === 'mathbot-rush-3d') {
    return <MathBotRushExperience game={game} similar={similar} />;
  }
  if (game.slug === 'marble-rush-3d') {
    return <MarbleRushExperience game={game} similar={similar} />;
  }
  if (game.slug === 'tower-master-3d') {
    return <TowerMasterExperience game={game} similar={similar} />;
  }
  if (game.slug === 'snake-evolution-3d') {
    return <SnakeEvolutionExperience game={game} similar={similar} />;
  }
  if (game.slug === 'water-sort-3d') {
    return <WaterSortExperience game={game} similar={similar} />;
  }

  const isMultiplayer = game.playerMode === 'multiplayer' || game.playerMode === 'both';

  const handleToggleFavorite = async () => {
    if (!user || !token) {
      router.push(`/login?redirect=/games/${game.slug}`);
      return;
    }
    setFavLoading(true);
    try {
      await apiFetch(`/api/favorites/${game.id}`, {
        method: favorited ? 'DELETE' : 'POST',
        token,
      });
      setFavorited(!favorited);
    } catch {
      // Ignore transient error
    } finally {
      setFavLoading(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      setRoomError('Enter a valid 6-character room code.');
      return;
    }
    setRoomError('');
    router.push(`/play/${game.slug}?mode=private_join&roomCode=${clean}`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      {/* Main Hero Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="relative aspect-video rounded-3xl overflow-hidden border border-[#E7E1FA] bg-white shadow-xl">
            <GameThumbnailImage
              src={game.bannerImage ?? game.thumbnail}
              slug={game.slug}
              title={game.title}
              primaryCategory={game.primaryCategory}
              gameType={game.gameType}
              alt={game.title}
              loading="eager"
              className="w-full h-full object-cover"
            />
          </div>

          <SurfaceCard className="p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#1E1B4B]">About {game.title}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{game.description}</p>

            <div className="pt-2 border-t border-[#EFEAFB] space-y-2">
              <h3 className="text-sm font-bold text-[#1E1B4B]">How to Play</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{game.instructions}</p>
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-indigo-400" />
              <h2 className="text-lg font-bold text-[#1E1B4B]">Controls</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {game.controls.map((ctrl) => (
                <div
                  key={ctrl.action}
                  className="flex items-center justify-between p-3 rounded-2xl bg-[#F8F6FF] border border-[#E7E1FA]"
                >
                  <span className="text-xs font-semibold text-slate-700">{ctrl.action}</span>
                  <div className="flex items-center gap-1.5">
                    {ctrl.keys.map((k) => (
                      <kbd
                        key={k}
                        className="px-2 py-0.5 text-[11px] font-mono rounded-md bg-white text-[#1E1B4B] border border-[#DDD5F8]"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>

        {/* Action Sidebar */}
        <div className="lg:col-span-5 space-y-5">
          <SurfaceCard className="p-6 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">
                <Box className="w-3 h-3" />
                {game.engine.toUpperCase()} · {game.gameType.toUpperCase()}
              </Badge>
              <Badge variant={isMultiplayer ? 'emerald' : 'default'}>
                <Users className="w-3 h-3" />
                {isMultiplayer ? 'Multiplayer' : 'Single Player'}
              </Badge>
              <Badge variant="amber">
                <Star className="w-3 h-3 fill-amber-400" />
                {game.rating.toFixed(1)}
              </Badge>
            </div>

            <div>
              <h1 className="text-3xl font-black text-[#1E1B4B] tracking-tight">{game.title}</h1>
              <p className="text-sm text-slate-600 mt-1">{game.shortDescription}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              {game.categories.map((cat) => (
                <Link
                  key={cat}
                  href={`/category/${cat}`}
                  className="px-3 py-1 rounded-full bg-[#F5F2FF] border border-[#E7E1FA] text-xs font-semibold text-violet-700 hover:bg-violet-100 capitalize"
                >
                  {cat.replace('-', ' ')}
                </Link>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <Link href={`/play/${game.slug}`} className="flex-1">
                <Button size="lg" className="w-full">
                  <Play className="w-4 h-4 fill-white" />
                  {isMultiplayer ? 'Play Online Now' : 'Play Now'}
                </Button>
              </Link>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => void handleToggleFavorite()}
                disabled={favLoading}
                aria-label="Favorite game"
                title="Save to favorites"
              >
                <Heart className={`w-4 h-4 ${favorited ? 'fill-rose-500 text-rose-500' : 'text-slate-300'}`} />
              </Button>
            </div>

            {isMultiplayer && (
              <div className="pt-4 border-t border-[#EFEAFB] space-y-3">
                <h3 className="text-sm font-bold text-[#1E1B4B]">Multiplayer Options</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link href={`/play/${game.slug}?mode=matchmaking`}>
                    <Button variant="secondary" className="w-full" size="md">
                      Play Online
                    </Button>
                  </Link>
                  <Link href={`/play/${game.slug}?mode=private_create`}>
                    <Button variant="outline" className="w-full" size="md">
                      Create Private Room
                    </Button>
                  </Link>
                </div>

                <form onSubmit={handleJoinRoom} className="space-y-2 pt-1">
                  <label className="block text-xs text-slate-400">Join Friend Room by Code</label>
                  <div className="flex gap-2">
                    <Input
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                      placeholder="6-CHAR CODE (E.G. A7K9P2)"
                      maxLength={6}
                      className="uppercase font-mono tracking-wider"
                    />
                    <Button type="submit" variant="primary">
                      Join Room
                    </Button>
                  </div>
                  {roomError && <p className="text-xs text-rose-400">{roomError}</p>}
                </form>
              </div>
            )}

            <div className="pt-4 border-t border-[#EFEAFB] grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-500 block">Supported Devices</span>
                <div className="flex items-center gap-2 mt-1 text-[#1E1B4B]">
                  {game.supportedDevices.includes('desktop') && <span title="Desktop"><Laptop className="w-4 h-4" /></span>}
                  {game.supportedDevices.includes('tablet') && <span title="Tablet"><Tablet className="w-4 h-4" /></span>}
                  {game.supportedDevices.includes('mobile') && <span title="Mobile"><Smartphone className="w-4 h-4" /></span>}
                </div>
              </div>
              <div>
                <span className="text-slate-500 block">Total Plays</span>
                <span className="text-[#1E1B4B] font-bold mt-1 block">
                  {game.playCount.toLocaleString()}
                </span>
              </div>
            </div>
          </SurfaceCard>
        </div>
      </div>

      {/* Similar Games */}
      {similar.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-[#1E1B4B]">Similar Games</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {similar.map((item) => (
              <GameCard key={item.id} game={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
