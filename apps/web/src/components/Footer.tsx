import { Gamepad2 } from 'lucide-react';
import Link from 'next/link';
import React from 'react';

export function Footer() {
  return (
    <footer className="border-t border-white/[0.08] bg-[#080B11] mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-2 md:grid-cols-4 gap-8 text-sm">
        <div className="col-span-2 md:col-span-1 space-y-3">
          <div className="flex items-center gap-2">
            <Gamepad2 className="w-5 h-5 text-indigo-400" />
            <span className="font-bold text-white text-base">PlayGrid</span>
          </div>
          <p className="text-slate-400 text-xs leading-relaxed">
            Instant browser gaming platform featuring hardware-accelerated Babylon.js 3D worlds, Phaser 3 multiplayer arenas, and verified HTML5 titles.
          </p>
        </div>

        <div className="space-y-2.5">
          <h4 className="font-semibold text-slate-200 text-xs uppercase tracking-wider">Browse</h4>
          <ul className="space-y-2 text-slate-400 text-xs">
            <li><Link href="/games" className="hover:text-white transition-colors">All Games</Link></li>
            <li><Link href="/category/3d-games" className="hover:text-white transition-colors">3D Games</Link></li>
            <li><Link href="/category/multiplayer" className="hover:text-white transition-colors">Multiplayer</Link></li>
            <li><Link href="/category/racing" className="hover:text-white transition-colors">Racing</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <h4 className="font-semibold text-slate-200 text-xs uppercase tracking-wider">Compete</h4>
          <ul className="space-y-2 text-slate-400 text-xs">
            <li><Link href="/leaderboards" className="hover:text-white transition-colors">Global Leaderboards</Link></li>
            <li><Link href="/play/strike-sector-arena" className="hover:text-white transition-colors">Quick Matchmaking</Link></li>
            <li><Link href="/profile" className="hover:text-white transition-colors">Player Profile</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <h4 className="font-semibold text-slate-200 text-xs uppercase tracking-wider">Platform</h4>
          <ul className="space-y-2 text-slate-400 text-xs">
            <li><Link href="/login" className="hover:text-white transition-colors">Sign In</Link></li>
            <li><Link href="/register" className="hover:text-white transition-colors">Create Account</Link></li>
            <li><Link href="/admin" className="hover:text-white transition-colors">Admin Console</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/[0.06] py-5 px-4 sm:px-6 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <span>© {new Date().getFullYear()} PlayGrid Interactive. Zero-download browser gaming.</span>
        <span>WebGL 2 · WebGPU Ready · Colyseus Authoritative Multiplayer</span>
      </div>
    </footer>
  );
}
