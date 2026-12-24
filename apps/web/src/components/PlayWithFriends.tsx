'use client';

import type { GameRegistryEntry } from '@playgrid/shared-types';
import {
  Check,
  Copy,
  Link2,
  Loader2,
  Play,
  PlusCircle,
  RefreshCw,
  Users,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import dynamic from 'next/dynamic';
import { GameThumbnailImage } from '@/components/GameThumbnailImage';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { COLYSEUS_URL, apiFetch } from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

const MultiplayerSceneCanvas = dynamic(
  () => import('@/components/three/MultiplayerSceneCanvas'),
  { ssr: false }
);

interface CreatedRoomInfo {
  roomId: string;
  roomCode: string;
  gameSlug: string;
  clients: number;
  maxClients: number;
  phase: string;
  players: string[];
}

function getColyseusHttpBase(): string {
  return COLYSEUS_URL.replace(/^ws(s?):/, 'http$1:');
}

export function PlayWithFriends({
  multiplayerGames,
  loading = false,
}: {
  multiplayerGames: GameRegistryEntry[];
  loading?: boolean;
}) {
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { user, token } = useAuthStore();

  const sceneRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [webglOk, setWebglOk] = useState(true);

  // Create Room state
  const [selectedSlug, setSelectedSlug] = useState<string>(
    multiplayerGames[0]?.slug ?? 'strike-sector-arena'
  );
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createdRoom, setCreatedRoom] = useState<CreatedRoomInfo | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [refreshingRoom, setRefreshingRoom] = useState(false);

  // Join Room state
  const [joinCode, setJoinCode] = useState('');
  const [joiningRoom, setJoiningRoom] = useState(false);
  const [joinError, setJoinError] = useState('');

  useEffect(() => {
    const firstSlug = multiplayerGames[0]?.slug;
    if (firstSlug && !multiplayerGames.some((g) => g.slug === selectedSlug)) {
      setSelectedSlug(firstSlug);
    }
  }, [multiplayerGames, selectedSlug]);

  useEffect(() => {
    const checkSize = () => setIsMobile(window.innerWidth < 768);
    checkSize();
    window.addEventListener('resize', checkSize);

    try {
      const c = document.createElement('canvas');
      setWebglOk(Boolean(c.getContext('webgl2') || c.getContext('webgl')));
    } catch {
      setWebglOk(false);
    }

    if (sceneRef.current) {
      const obs = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) setInView(true);
        },
        { rootMargin: '140px' }
      );
      obs.observe(sceneRef.current);
      return () => {
        window.removeEventListener('resize', checkSize);
        obs.disconnect();
      };
    }
    return () => window.removeEventListener('resize', checkSize);
  }, []);

  const refreshCreatedRoom = useCallback(async (roomCode: string) => {
    setRefreshingRoom(true);
    try {
      const res = await fetch(
        `${getColyseusHttpBase()}/rooms/lookup/${encodeURIComponent(roomCode)}`
      );
      if (res.ok) {
        const data = (await res.json()) as {
          roomId: string;
          roomCode: string;
          clients: number;
          maxClients: number;
          phase?: string;
          players?: string[];
        };
        setCreatedRoom((prev) =>
          prev
            ? {
                ...prev,
                clients: data.clients,
                maxClients: data.maxClients,
                phase: data.phase ?? prev.phase,
                players: data.players ?? prev.players,
              }
            : null
        );
      }
    } catch {
      // Ignore transient poll errors
    } finally {
      setRefreshingRoom(false);
    }
  }, []);

  useEffect(() => {
    if (!createdRoom) return;
    const interval = setInterval(() => {
      void refreshCreatedRoom(createdRoom.roomCode);
    }, 3500);
    return () => clearInterval(interval);
  }, [createdRoom, refreshCreatedRoom]);

  const handleCreateRoom = async () => {
    if (!selectedSlug) return;
    setCreatingRoom(true);
    setCreateError('');
    try {
      const res = await fetch(`${getColyseusHttpBase()}/rooms/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isPrivate: true,
          username: user?.username,
        }),
      });
      const json = (await res.json()) as {
        roomId?: string;
        roomCode?: string;
        clients?: number;
        maxClients?: number;
        phase?: string;
        players?: string[];
        error?: string;
      };
      if (!res.ok || !json.roomId || !json.roomCode) {
        throw new Error(json.error ?? 'Failed to create multiplayer room');
      }

      // Optionally notify backend room registry (non-blocking)
      void apiFetch('/api/rooms', {
        method: 'POST',
        token,
        body: JSON.stringify({
          gameSlug: selectedSlug,
          isPrivate: true,
          maxPlayers: json.maxClients ?? 8,
        }),
      }).catch(() => undefined);

      setCreatedRoom({
        roomId: json.roomId,
        roomCode: json.roomCode,
        gameSlug: selectedSlug,
        clients: json.clients ?? 0,
        maxClients: json.maxClients ?? 8,
        phase: json.phase ?? 'waiting',
        players: json.players ?? [],
      });
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : 'Unable to connect to the Colyseus multiplayer server.'
      );
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleCopyCode = () => {
    if (!createdRoom) return;
    void navigator.clipboard.writeText(createdRoom.roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyInvite = () => {
    if (!createdRoom || typeof window === 'undefined') return;
    const url = `${window.location.origin}/play/${createdRoom.gameSlug}?mode=private_join&roomCode=${createdRoom.roomCode}`;
    void navigator.clipboard.writeText(url);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 1800);
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      setJoinError('Enter a valid 6-character room code (example: K7M4P2).');
      return;
    }

    setJoiningRoom(true);
    setJoinError('');
    try {
      const res = await fetch(
        `${getColyseusHttpBase()}/rooms/lookup/${encodeURIComponent(clean)}`
      );
      const data = (await res.json().catch(() => ({}))) as {
        roomId?: string;
        clients?: number;
        maxClients?: number;
        error?: string;
      };

      if (!res.ok || !data.roomId) {
        throw new Error(
          data.error ?? `Room "${clean}" was not found or has ended.`
        );
      }

      if (
        typeof data.clients === 'number' &&
        typeof data.maxClients === 'number' &&
        data.clients >= data.maxClients
      ) {
        throw new Error(
          `Room "${clean}" is currently full (${data.clients}/${data.maxClients} players).`
        );
      }

      const targetSlug = multiplayerGames[0]?.slug ?? 'strike-sector-arena';
      router.push(`/play/${targetSlug}?mode=private_join&roomCode=${clean}`);
    } catch (err) {
      setJoinError(
        err instanceof Error
          ? err.message
          : 'Unable to reach multiplayer server to verify room code.'
      );
    } finally {
      setJoiningRoom(false);
    }
  };

  return (
    <motion.section
      initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.4 }}
      aria-labelledby="play-with-friends-heading"
      className="py-14 sm:py-16 bg-[#FFFFFF] border-b border-slate-200/80"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
        {/* Main Two-Column Showcase: 3D Scene (Left) + Header & Action Cards (Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* 3D Multiplayer Environment (Top on Mobile/Tablet, Left on Desktop) */}
          <div className="lg:col-span-6 order-1">
            <div
              ref={sceneRef}
              className="relative h-[320px] sm:h-[400px] lg:h-[470px] rounded-[2rem] bg-[#F8FAFC] border border-slate-200/90 overflow-hidden shadow-[0_18px_42px_-20px_rgba(2,132,199,0.22)]"
            >
              {inView && webglOk ? (
                <MultiplayerSceneCanvas
                  reducedMotion={prefersReducedMotion}
                  isMobile={isMobile}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8">
                  <img
                    src="/categories/multiplayer.svg"
                    alt="Play With Friends 3D showcase"
                    className="w-full max-w-md h-auto object-contain"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Header + Create & Join Action Cards */}
          <div className="lg:col-span-6 order-2 space-y-6">
            <div className="space-y-2.5">
              <div className="inline-flex items-center px-3 py-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] text-[11px] font-extrabold uppercase tracking-widest text-[#0284C7]">
                BETTER TOGETHER
              </div>

              <div className="flex items-center gap-3">
                <h2
                  id="play-with-friends-heading"
                  className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight"
                >
                  Play With Friends
                </h2>
                {/* Sleek 3D-shaded monochromatic trophy emblem */}
                <svg
                  viewBox="0 0 48 48"
                  className="w-10 h-10 shrink-0"
                  aria-hidden="true"
                >
                  <path
                    d="M14 10 H34 V20 C34 26.5 29.5 31 24 31 C18.5 31 14 26.5 14 20 Z"
                    fill="#0284C7"
                  />
                  <path
                    d="M24 10 H34 V20 C34 26.5 29.5 31 24 31 Z"
                    fill="#0369A1"
                  />
                  <path
                    d="M14 14 H9 C9 20 11 23 14 23"
                    stroke="#38BDF8"
                    strokeWidth="3"
                    fill="none"
                    strokeLinecap="round"
                  />
                  <path
                    d="M34 14 H39 C39 20 37 23 34 23"
                    stroke="#38BDF8"
                    strokeWidth="3"
                    fill="none"
                    strokeLinecap="round"
                  />
                  <rect x="21" y="31" width="6" height="7" fill="#0369A1" />
                  <rect x="15" y="37" width="18" height="4" rx="2" fill="#0EA5E9" />
                </svg>
              </div>

              <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                Great games are even better together. Invite your friends, create a room, and let the fun begin.
              </p>
            </div>

            {/* Two Prominent Action Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* CREATE A ROOM CARD */}
              <motion.div
                whileHover={prefersReducedMotion ? undefined : { y: -4 }}
                transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                className="rounded-2xl bg-[#F8FAFC] border border-slate-200 hover:border-[#7DD3FC] p-5 flex flex-col justify-between gap-4 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.12)] transition-all"
              >
                <div className="space-y-3">
                  <div className="rounded-xl overflow-hidden border border-slate-200/80 bg-white">
                    <img
                      src="/multiplayer/create-room.svg"
                      alt="Create private multiplayer room"
                      className="w-full h-24 object-cover"
                      loading="lazy"
                    />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">Create a Room</h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Start your own game room and invite your friends.
                    </p>
                  </div>

                  {multiplayerGames.length > 0 && (
                    <div>
                      <label
                        htmlFor="mp-game-select"
                        className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1"
                      >
                        Select Game
                      </label>
                      <select
                        id="mp-game-select"
                        value={selectedSlug}
                        onChange={(e) => {
                          setSelectedSlug(e.target.value);
                          setCreatedRoom(null);
                        }}
                        className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#0284C7]"
                      >
                        {multiplayerGames.map((g) => (
                          <option key={g.id} value={g.slug}>
                            {g.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {!createdRoom ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => void handleCreateRoom()}
                      disabled={creatingRoom || multiplayerGames.length === 0}
                      className="w-full h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold shadow-[0_4px_0_#0369A1] active:translate-y-[1px] inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {creatingRoom ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Creating...
                        </>
                      ) : (
                        <>
                          <PlusCircle className="w-4 h-4" />
                          Create Room
                        </>
                      )}
                    </button>
                    {createError && (
                      <p className="text-xs font-medium text-rose-600">{createError}</p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl bg-white border border-[#BAE6FD] p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase text-slate-500">
                        Room Code
                      </span>
                      <button
                        type="button"
                        onClick={() => void refreshCreatedRoom(createdRoom.roomCode)}
                        className="text-slate-400 hover:text-[#0284C7] cursor-pointer"
                        title="Refresh room status"
                        aria-label="Refresh room status"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshingRoom ? 'animate-spin' : ''}`} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-lg font-mono font-black tracking-widest text-[#0284C7]">
                        {createdRoom.roomCode}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          className="p-1.5 rounded-lg bg-[#F0F9FF] text-[#0369A1] hover:bg-[#E0F2FE] cursor-pointer"
                          title="Copy room code"
                          aria-label="Copy room code"
                        >
                          {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyInvite}
                          className="p-1.5 rounded-lg bg-[#F0F9FF] text-[#0369A1] hover:bg-[#E0F2FE] cursor-pointer"
                          title="Copy invite link"
                          aria-label="Copy invite link"
                        >
                          {copiedInvite ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                      <span className="capitalize">Status: {createdRoom.phase}</span>
                      <span>
                        {createdRoom.clients}/{createdRoom.maxClients} joined
                      </span>
                    </div>

                    <Link
                      href={`/play/${createdRoom.gameSlug}?mode=private_join&roomCode=${createdRoom.roomCode}`}
                      className="w-full h-9 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      Enter Room &amp; Play
                    </Link>
                  </div>
                )}
              </motion.div>

              {/* JOIN A ROOM CARD */}
              <motion.div
                whileHover={prefersReducedMotion ? undefined : { y: -4 }}
                transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                className="rounded-2xl bg-[#F8FAFC] border border-slate-200 hover:border-[#7DD3FC] p-5 flex flex-col justify-between gap-4 shadow-[0_10px_28px_-16px_rgba(15,23,42,0.12)] transition-all"
              >
                <div className="space-y-3">
                  <div className="rounded-xl overflow-hidden border border-slate-200/80 bg-white">
                    <img
                      src="/multiplayer/join-room.svg"
                      alt="Join friend multiplayer room"
                      className="w-full h-24 object-cover"
                      loading="lazy"
                    />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">Join a Room</h3>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Have a room code? Enter it and join your friends.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleJoinRoom} className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="mp-join-room-code"
                      className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1"
                    >
                      6-Character Code
                    </label>
                    <input
                      id="mp-join-room-code"
                      type="text"
                      value={joinCode}
                      onChange={(e) => {
                        setJoinCode(e.target.value.toUpperCase());
                        if (joinError) setJoinError('');
                      }}
                      placeholder="E.G. K7M4P2"
                      maxLength={6}
                      className="w-full h-10 px-3 rounded-xl bg-white border border-slate-300 text-sm font-mono font-bold uppercase tracking-widest text-slate-900 placeholder:text-slate-400 placeholder:font-sans placeholder:tracking-normal focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#E0F2FE]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={joiningRoom}
                    className="w-full h-11 rounded-xl bg-white hover:bg-[#F0F9FF] text-slate-900 border border-slate-300 text-sm font-bold shadow-[0_4px_0_#CBD5E1] active:translate-y-[1px] inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {joiningRoom ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                        Connecting...
                      </>
                    ) : (
                      <>
                        <Users className="w-4 h-4 text-[#0284C7]" />
                        Join Room
                      </>
                    )}
                  </button>

                  {joinError && (
                    <p role="alert" className="text-xs font-medium text-rose-600">
                      {joinError}
                    </p>
                  )}
                </form>
              </motion.div>
            </div>
          </div>
        </div>

        {/* =================================================================
            SUBSECTION: Find Games to Play Together
           ================================================================= */}
        <div className="space-y-5 pt-4 border-t border-slate-200/80">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Find Games to Play Together
              </h3>
              <p className="text-sm text-slate-500 mt-0.5">
                Real-time online arenas with private friend rooms and quick matchmaking.
              </p>
            </div>
            <Link
              href="/category/multiplayer"
              className="text-sm font-bold text-[#0369A1] hover:text-[#0284C7] self-start sm:self-auto"
            >
              Explore Multiplayer →
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-64 rounded-[1.5rem] bg-slate-100 border border-slate-200 animate-pulse"
                />
              ))}
            </div>
          ) : multiplayerGames.length === 0 ? (
            <div className="rounded-3xl bg-[#F8FAFC] border border-slate-200 p-8 text-center text-sm text-slate-500">
              No multiplayer titles are published right now. Check back soon or{' '}
              <Link href="/games" className="text-[#0284C7] font-bold underline">
                browse single-player games
              </Link>
              .
            </div>
          ) : (
            <div className="flex gap-5 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory">
              {multiplayerGames.map((game) => (
                <article
                  key={game.id}
                  className="w-[86%] sm:w-[calc((100%-20px)/2)] lg:w-[calc((100%-40px)/3)] shrink-0 snap-start rounded-[1.5rem] bg-white border border-slate-200 hover:border-[#7DD3FC] shadow-[0_12px_30px_-16px_rgba(15,23,42,0.14)] overflow-hidden flex flex-col justify-between transition-all"
                >
                  <Link href={`/games/${game.slug}`} className="block group">
                    <div className="relative aspect-[16/10] bg-[#F0F9FF] overflow-hidden">
                      <GameThumbnailImage
                        src={game.thumbnail}
                        slug={game.slug}
                        title={game.title}
                        primaryCategory={game.primaryCategory}
                        gameType={game.gameType}
                        alt={game.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  </Link>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <Link href={`/games/${game.slug}`}>
                        <h4 className="font-extrabold text-lg text-slate-900 hover:text-[#0284C7] transition-colors">
                          {game.title}
                        </h4>
                      </Link>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] font-bold text-[#0369A1]">
                          {game.playerMode === 'both'
                            ? 'Solo & Online Multiplayer'
                            : 'Online Multiplayer'}
                        </span>
                        {game.multiplayerConfig?.maxPlayers && (
                          <span className="text-slate-500 font-semibold">
                            Up to {game.multiplayerConfig.maxPlayers} players
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <Link
                        href={`/play/${game.slug}?mode=matchmaking`}
                        className="flex-1 h-10 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-[0_3px_0_#0369A1] transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 fill-white" />
                        Play Together
                      </Link>
                      <Link
                        href={`/games/${game.slug}`}
                        className="h-10 px-3.5 rounded-xl bg-white hover:bg-[#F0F9FF] border border-slate-300 text-xs font-bold text-slate-700 inline-flex items-center justify-center transition-colors"
                      >
                        Lobby
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}
