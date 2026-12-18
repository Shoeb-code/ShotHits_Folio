import { Gamepad2, Heart } from 'lucide-react';
import Link from 'next/link';
import React from 'react';

export function Footer() {
  return (
    <footer className="border-t border-[#E6DFFA] bg-[#F4F0FD] mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-2 md:grid-cols-4 gap-8 text-sm">
        <div className="col-span-2 md:col-span-1 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-violet-500 flex items-center justify-center">
              <Gamepad2 className="w-4 h-4 text-white" />
            </div>
            <span className="font-extrabold text-[#1E1B4B] text-base">PlayGrid</span>
          </div>
          <p className="text-slate-600 text-xs leading-relaxed">
            Free browser-based 2D and 3D games ready to play instantly with friends anytime.
          </p>
        </div>

        <div className="space-y-2.5">
          <h4 className="font-bold text-[#1E1B4B] text-xs uppercase tracking-wider">Explore</h4>
          <ul className="space-y-2 text-slate-600 text-xs">
            <li><Link href="/games" className="hover:text-violet-700 transition-colors">All Games</Link></li>
            <li><Link href="/category/3d-games" className="hover:text-violet-700 transition-colors">3D Adventures</Link></li>
            <li><Link href="/category/multiplayer" className="hover:text-violet-700 transition-colors">Multiplayer</Link></li>
            <li><Link href="/#relax-and-play" className="hover:text-violet-700 transition-colors">Relax &amp; Play</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <h4 className="font-bold text-[#1E1B4B] text-xs uppercase tracking-wider">Play Together</h4>
          <ul className="space-y-2 text-slate-600 text-xs">
            <li><Link href="/games/strike-sector-arena" className="hover:text-violet-700 transition-colors">Create / Join Room</Link></li>
            <li><Link href="/leaderboards" className="hover:text-violet-700 transition-colors">Leaderboards</Link></li>
            <li><Link href="/profile" className="hover:text-violet-700 transition-colors">Player Profile</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <h4 className="font-bold text-[#1E1B4B] text-xs uppercase tracking-wider">Account</h4>
          <ul className="space-y-2 text-slate-600 text-xs">
            <li><Link href="/login" className="hover:text-violet-700 transition-colors">Login</Link></li>
            <li><Link href="/register" className="hover:text-violet-700 transition-colors">Register</Link></li>
            <li><Link href="/admin" className="hover:text-violet-700 transition-colors">Admin Console</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#E6DFFA] py-5 px-4 sm:px-6 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          © {new Date().getFullYear()} PlayGrid · Built with <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" /> for instant browser fun.
        </span>
        <span>Zero Downloads · Babylon.js 3D · Phaser 3 · Colyseus Multiplayer</span>
      </div>
    </footer>
  );
}
