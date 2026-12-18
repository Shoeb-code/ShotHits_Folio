'use client';

import type { AdminAnalytics, GameRegistryEntry } from '@playgrid/shared-types';
import { Badge, Button, Input, SurfaceCard } from '@playgrid/ui';
import { ShieldCheck } from 'lucide-react';
import React, { useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export default function StandaloneAdminPage() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [games, setGames] = useState<GameRegistryEntry[]>([]);

  const loadData = async (jwt: string) => {
    const [aRes, gRes] = await Promise.all([
      fetch(`${API_BASE}/api/admin/analytics`, { headers: { Authorization: `Bearer ${jwt}` } }),
      fetch(`${API_BASE}/api/games?includeUnpublished=true&limit=50`, { headers: { Authorization: `Bearer ${jwt}` } }),
    ]);
    if (!aRes.ok) throw new Error('Admin authorization failed');
    const aJson = (await aRes.json()) as { analytics: AdminAnalytics };
    const gJson = (await gRes.json()) as { items: GameRegistryEntry[] };
    setAnalytics(aJson.analytics);
    setGames(gJson.items);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as { token?: string; user?: { role: string }; error?: string };
      if (!res.ok || !json.token) throw new Error(json.error ?? 'Login failed');
      if (json.user?.role !== 'admin') throw new Error('Admin role required');
      setToken(json.token);
      await loadData(json.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate');
    }
  };

  if (!token) {
    return (
      <div className="max-w-md mx-auto px-4 py-20">
        <SurfaceCard className="p-8 space-y-5">
          <div className="flex items-center gap-2 text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Standalone Admin Portal</span>
          </div>
          <h1 className="text-2xl font-bold text-white">PlayGrid Admin Sign In</h1>
          <form onSubmit={handleLogin} className="space-y-4">
            <Input type="email" required placeholder="Admin email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input type="password" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <Button type="submit" className="w-full">Authenticate</Button>
          </form>
        </SurfaceCard>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-white">PlayGrid Standalone Admin Console</h1>
        <Button variant="secondary" onClick={() => setToken(null)}>Sign Out</Button>
      </div>
      {analytics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <SurfaceCard className="p-4"><div className="text-xs text-slate-400">Users</div><div className="text-2xl font-bold">{analytics.totalUsers}</div></SurfaceCard>
          <SurfaceCard className="p-4"><div className="text-xs text-slate-400">Published Games</div><div className="text-2xl font-bold">{analytics.publishedGames}</div></SurfaceCard>
          <SurfaceCard className="p-4"><div className="text-xs text-slate-400">Sessions</div><div className="text-2xl font-bold">{analytics.totalSessions}</div></SurfaceCard>
          <SurfaceCard className="p-4"><div className="text-xs text-slate-400">Active Rooms</div><div className="text-2xl font-bold">{analytics.activeMultiplayerRooms}</div></SurfaceCard>
        </div>
      )}
      <SurfaceCard className="p-6 space-y-3">
        <h2 className="font-bold text-white">Catalog Overview</h2>
        {games.map((g) => (
          <div key={g.id} className="flex items-center justify-between py-2 border-b border-white/5 text-sm">
            <span>{g.title} ({g.engine})</span>
            <Badge variant={g.status === 'published' ? 'emerald' : 'amber'}>{g.status}</Badge>
          </div>
        ))}
      </SurfaceCard>
    </div>
  );
}
