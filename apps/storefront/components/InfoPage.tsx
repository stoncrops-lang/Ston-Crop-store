import React from 'react';
import { Header } from './Header';
import { Footer } from './Footer';

export function InfoPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-cream-50 flex flex-col">
      <Header />
      <article className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-20 text-sm text-obsidian-700 leading-relaxed [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-obsidian-950 [&_h2]:mt-8 [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-obsidian-950 border-b border-cream-300 pb-5">
          {title}
        </h1>
        {children}
      </article>
      <Footer />
    </main>
  );
}
