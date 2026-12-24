'use client';

import type {
  CategorySummary,
  GameDimension,
  GameEngine,
  GameRegistryEntry,
  GameStatus,
  PlayerMode,
} from '@playgrid/shared-types';
import { Badge, Button, Dialog, Input, SurfaceCard } from '@playgrid/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CheckCircle,
  Edit3,
  Gamepad2,
  Plus,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import React, { useState } from 'react';
import {
  apiFetch,
  type AdminAnalyticsPayload,
  type AdminSubmissionsPayload,
} from '@/lib/api-client';
import { useAuthStore } from '@/store/useAuthStore';

export default function AdminDashboardPage() {
  const { user, token, initialized } = useAuthStore();
  const queryClient = useQueryClient();

  const [showGameModal, setShowGameModal] = useState(false);
  const [editingGame, setEditingGame] = useState<GameRegistryEntry | null>(null);
  const [formError, setFormError] = useState('');
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catDesc, setCatDesc] = useState('');

  // Game form fields
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [thumbnail, setThumbnail] = useState('/thumbnails/hexgrid-vault.svg');
  const [engine, setEngine] = useState<GameEngine>('html5');
  const [gameType, setGameType] = useState<GameDimension>('2d');
  const [playerMode, setPlayerMode] = useState<PlayerMode>('singleplayer');
  const [primaryCategory, setPrimaryCategory] = useState('arcade');
  const [assetLocation, setAssetLocation] = useState('/external-games/hexgrid-vault/index.html');
  const [iframeUrl, setIframeUrl] = useState('/external-games/hexgrid-vault/index.html');
  const [status, setStatus] = useState<GameStatus>('published');

  const isAdmin = Boolean(user && user.role === 'admin' && token);

  const analyticsQuery = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: () => apiFetch<AdminAnalyticsPayload>('/api/admin/analytics', { token }),
    enabled: isAdmin,
  });

  const gamesQuery = useQuery({
    queryKey: ['admin-games'],
    queryFn: () => apiFetch<{ items: GameRegistryEntry[] }>('/api/games?includeUnpublished=true&limit=60', { token }),
    enabled: isAdmin,
  });

  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => apiFetch<{ categories: CategorySummary[] }>('/api/categories'),
    enabled: isAdmin,
  });

  const submissionsQuery = useQuery({
    queryKey: ['admin-submissions'],
    queryFn: () => apiFetch<AdminSubmissionsPayload>('/api/admin/submissions', { token }),
    enabled: isAdmin,
  });

  const openCreateModal = () => {
    setEditingGame(null);
    setTitle('');
    setSlug('');
    setShortDescription('');
    setDescription('');
    setInstructions('Use mouse or keyboard controls to play.');
    setThumbnail('/thumbnails/hexgrid-vault.svg');
    setEngine('html5');
    setGameType('2d');
    setPlayerMode('singleplayer');
    setPrimaryCategory('arcade');
    setAssetLocation('/external-games/hexgrid-vault/index.html');
    setIframeUrl('/external-games/hexgrid-vault/index.html');
    setStatus('published');
    setFormError('');
    setShowGameModal(true);
  };

  const openEditModal = (g: GameRegistryEntry) => {
    setEditingGame(g);
    setTitle(g.title);
    setSlug(g.slug);
    setShortDescription(g.shortDescription);
    setDescription(g.description);
    setInstructions(g.instructions);
    setThumbnail(g.thumbnail);
    setEngine(g.engine);
    setGameType(g.gameType);
    setPlayerMode(g.playerMode);
    setPrimaryCategory(g.primaryCategory);
    setAssetLocation(g.assetLocation);
    setIframeUrl(g.launchConfig.iframeUrl ?? '');
    setStatus(g.status);
    setFormError('');
    setShowGameModal(true);
  };

  const handleSaveGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const payload = {
      title,
      slug,
      shortDescription,
      description,
      instructions,
      thumbnail,
      engine,
      gameType,
      playerMode,
      assetLocation,
      iframeUrl: engine === 'html5' ? iframeUrl : undefined,
      categories: [primaryCategory],
      primaryCategory,
      controls: [{ action: 'Primary Action', keys: ['Space', 'Click'] }],
      supportedDevices: ['desktop', 'mobile'] as ('desktop' | 'mobile')[],
      status,
    };

    try {
      if (editingGame) {
        await apiFetch(`/api/admin/games/${editingGame.id}`, {
          method: 'PATCH',
          token,
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/admin/games', {
          method: 'POST',
          token,
          body: JSON.stringify(payload),
        });
      }
      setShowGameModal(false);
      await queryClient.invalidateQueries({ queryKey: ['admin-games'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save game');
    }
  };

  const handleTogglePublish = async (g: GameRegistryEntry) => {
    const next = g.status === 'published' ? 'draft' : 'published';
    await apiFetch(`/api/admin/games/${g.id}/publish`, {
      method: 'POST',
      token,
      body: JSON.stringify({ status: next }),
    });
    await queryClient.invalidateQueries({ queryKey: ['admin-games'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
  };

  const handleDeleteGame = async (g: GameRegistryEntry) => {
    await apiFetch(`/api/admin/games/${g.id}`, {
      method: 'DELETE',
      token,
    });
    await queryClient.invalidateQueries({ queryKey: ['admin-games'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
  };

  const handleThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result ?? '');
      const base64Data = result.split(',')[1] ?? '';
      try {
        const res = await apiFetch<{ url: string }>('/api/admin/uploads/thumbnail', {
          method: 'POST',
          token,
          body: JSON.stringify({
            filename: file.name.replace(/[^a-zA-Z0-9._-]/g, '_'),
            mimeType: file.type,
            base64Data,
          }),
        });
        setThumbnail(res.url);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Upload failed');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/categories', {
      method: 'POST',
      token,
      body: JSON.stringify({ name: catName, slug: catSlug, description: catDesc }),
    });
    setCatName('');
    setCatSlug('');
    setCatDesc('');
    await queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
  };

  const handleSubmissionAction = async (id: string, nextStatus: 'approved' | 'rejected') => {
    await apiFetch(`/api/admin/submissions/${id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status: nextStatus }),
    });
    await queryClient.invalidateQueries({ queryKey: ['admin-submissions'] });
  };

  if (!initialized) {
    return <div className="max-w-7xl mx-auto px-6 py-16 text-center text-slate-400">Verifying admin authorization...</div>;
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <SurfaceCard className="p-8 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
          <h1 className="text-xl font-bold text-[#1E1B4B]">Administrator Access Required</h1>
          <p className="text-sm text-slate-500">
            This console is protected by server-side role authorization. Sign in with an admin account to manage the platform.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link href="/login?redirect=/admin">
              <Button>Sign In as Admin</Button>
            </Link>
            <Link href="/">
              <Button variant="secondary">Return Home</Button>
            </Link>
          </div>
        </SurfaceCard>
      </div>
    );
  }

  const analytics = analyticsQuery.data?.analytics;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge variant="emerald">Server-Side Protected Admin Console</Badge>
          <h1 className="text-3xl font-black text-[#1E1B4B] mt-2">Platform Operations</h1>
        </div>
        <Button onClick={openCreateModal}>
          <Plus className="w-4 h-4" />
          Add New Game
        </Button>
      </div>

      {/* Analytics KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SurfaceCard className="p-5 space-y-1">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-indigo-400" /> Registered Users
          </div>
          <div className="text-2xl font-extrabold text-[#1E1B4B]">{analytics?.totalUsers ?? '—'}</div>
        </SurfaceCard>
        <SurfaceCard className="p-5 space-y-1">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Gamepad2 className="w-4 h-4 text-emerald-500" /> Published / Total Games
          </div>
          <div className="text-2xl font-extrabold text-[#1E1B4B]">
            {analytics ? `${analytics.publishedGames} / ${analytics.totalGames}` : '—'}
          </div>
        </SurfaceCard>
        <SurfaceCard className="p-5 space-y-1">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-amber-500" /> Total Sessions
          </div>
          <div className="text-2xl font-extrabold text-[#1E1B4B]">{analytics?.totalSessions ?? '—'}</div>
        </SurfaceCard>
        <SurfaceCard className="p-5 space-y-1">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-sky-500" /> Active Players / Rooms
          </div>
          <div className="text-2xl font-extrabold text-[#1E1B4B]">
            {analytics ? `${analytics.activePlayers} / ${analytics.activeMultiplayerRooms}` : '—'}
          </div>
        </SurfaceCard>
      </div>

      {/* Game Catalog Management */}
      <SurfaceCard className="p-6 space-y-4">
        <h2 className="text-lg font-bold text-[#1E1B4B]">Game Catalog Management</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-[#EFEAFB]">
              <tr>
                <th className="py-2.5 pr-4">Title</th>
                <th className="py-2.5 pr-4">Engine</th>
                <th className="py-2.5 pr-4">Mode</th>
                <th className="py-2.5 pr-4">Plays</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F5F2FF]">
              {(gamesQuery.data?.items ?? []).map((g) => (
                <tr key={g.id} className="hover:bg-violet-50/40">
                  <td className="py-3 pr-4 font-semibold text-[#1E1B4B]">{g.title}</td>
                  <td className="py-3 pr-4 text-slate-600 uppercase text-xs">{g.engine} · {g.gameType}</td>
                  <td className="py-3 pr-4 text-slate-500 capitalize">{g.playerMode}</td>
                  <td className="py-3 pr-4 font-mono text-slate-600">{g.playCount.toLocaleString()}</td>
                  <td className="py-3 pr-4">
                    <Badge variant={g.status === 'published' ? 'emerald' : 'amber'}>{g.status}</Badge>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button variant="secondary" size="sm" onClick={() => void handleTogglePublish(g)}>
                        {g.status === 'published' ? 'Unpublish' : 'Publish'}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEditModal(g)} title="Edit game">
                        <Edit3 className="w-4 h-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void handleDeleteGame(g)} title="Delete game">
                        <Trash2 className="w-4 h-4 text-rose-400" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {/* Categories & Developer Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SurfaceCard className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#1E1B4B]">Manage Categories</h2>
          <div className="flex flex-wrap gap-2">
            {(categoriesQuery.data?.categories ?? []).map((c) => (
              <Badge key={c.id} variant="default">
                {c.name} ({c.gameCount ?? 0})
              </Badge>
            ))}
          </div>
          <form onSubmit={handleCreateCategory} className="space-y-3 pt-3 border-t border-white/[0.08]">
            <div className="grid grid-cols-2 gap-2">
              <Input
                required
                placeholder="Category Name"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
              />
              <Input
                required
                placeholder="slug-name"
                value={catSlug}
                onChange={(e) => setCatSlug(e.target.value)}
              />
            </div>
            <Input
              required
              placeholder="Short category description"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
            />
            <Button type="submit" variant="secondary" size="sm">
              Add Category
            </Button>
          </form>
        </SurfaceCard>

        <SurfaceCard className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#1E1B4B]">Developer Submissions</h2>
          <div className="space-y-3">
            {(submissionsQuery.data?.submissions ?? []).map((sub) => (
              <div
                key={sub.id}
                className="p-3.5 rounded-2xl bg-[#F8F6FF] border border-[#E7E1FA] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#1E1B4B] text-sm truncate">{sub.gameTitle}</div>
                  <div className="text-xs text-slate-500 truncate">
                    {sub.developerName} · {sub.engine.toUpperCase()} · {sub.licenseType}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge
                    variant={
                      sub.status === 'approved' ? 'emerald' : sub.status === 'rejected' ? 'rose' : 'amber'
                    }
                  >
                    {sub.status}
                  </Badge>
                  {sub.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleSubmissionAction(sub.id, 'approved')}
                        title="Approve"
                        className="text-emerald-400 hover:text-emerald-300 cursor-pointer"
                      >
                        <CheckCircle className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSubmissionAction(sub.id, 'rejected')}
                        title="Reject"
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>
      </div>

      {/* Add / Edit Game Modal */}
      <Dialog
        open={showGameModal}
        onClose={() => setShowGameModal(false)}
        title={editingGame ? `Edit ${editingGame.title}` : 'Add New Game'}
      >
        <form onSubmit={handleSaveGame} className="space-y-3 text-sm max-h-[70vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <Input required placeholder="Game Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <Input
              required
              disabled={Boolean(editingGame)}
              placeholder="game-slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
          </div>
          <Input
            required
            placeholder="Short summary (10-180 chars)"
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
          />
          <textarea
            required
            rows={3}
            placeholder="Full game description (min 20 chars)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full p-3 rounded-2xl bg-[#F8F6FF] border border-[#DFD8F7] text-sm text-[#1E1B4B]"
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value as GameEngine)}
              className="h-10 px-2 rounded-2xl bg-[#F8F6FF] border border-[#DFD8F7] text-[#1E1B4B]"
            >
              <option value="babylonjs">Babylon.js</option>
              <option value="threejs">Three.js</option>
              <option value="phaser3">Phaser 3</option>
              <option value="html5">HTML5</option>
              <option value="unity-webgl">Unity WebGL</option>
            </select>
            <select
              value={gameType}
              onChange={(e) => setGameType(e.target.value as GameDimension)}
              className="h-10 px-2 rounded-2xl bg-[#F8F6FF] border border-[#DFD8F7] text-[#1E1B4B]"
            >
              <option value="2d">2D</option>
              <option value="3d">3D</option>
            </select>
            <select
              value={playerMode}
              onChange={(e) => setPlayerMode(e.target.value as PlayerMode)}
              className="h-10 px-2 rounded-2xl bg-[#F8F6FF] border border-[#DFD8F7] text-[#1E1B4B]"
            >
              <option value="singleplayer">Single-Player</option>
              <option value="multiplayer">Multiplayer</option>
              <option value="both">Both</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              required
              placeholder="Primary category slug"
              value={primaryCategory}
              onChange={(e) => setPrimaryCategory(e.target.value)}
            />
            <Input
              required
              placeholder="Asset location"
              value={assetLocation}
              onChange={(e) => setAssetLocation(e.target.value)}
            />
          </div>
          {engine === 'html5' && (
            <Input
              placeholder="Allowlisted HTML5 iframe URL"
              value={iframeUrl}
              onChange={(e) => setIframeUrl(e.target.value)}
            />
          )}
          <div className="flex items-center gap-2">
            <Input
              required
              placeholder="Thumbnail URL"
              value={thumbnail}
              onChange={(e) => setThumbnail(e.target.value)}
            />
            <label className="inline-flex items-center gap-1.5 px-3 h-10 rounded-2xl bg-violet-100 border border-violet-200 text-xs font-semibold text-violet-700 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              Upload
              <input type="file" accept="image/*" className="hidden" onChange={handleThumbnailUpload} />
            </label>
          </div>
          {formError && <p className="text-xs text-rose-400">{formError}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setShowGameModal(false)}>
              Cancel
            </Button>
            <Button type="submit">{editingGame ? 'Save Changes' : 'Create Game'}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
