import React from 'react';
import './globals.css';

export const metadata = {
  title: 'PlayGrid Admin Console',
  description: 'Standalone administration portal for PlayGrid gaming platform.',
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0A0D14] text-slate-100">{children}</body>
    </html>
  );
}
