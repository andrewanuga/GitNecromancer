import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'GitNecromancer — Codebase Graveyard & Kiro MCP Resurrection Studio',
  description:
    'Transform any Git repository into an interactive gothic graveyard of deleted functions, files, and branches — with one-click Kiro MCP dead-code resurrection.',
  keywords: ['Git', 'Code Archaeology', 'Kiro', 'MCP', 'Dead Code', 'AST', 'Kiroween 2026'],
  icons: {
    icon: '/icon.svg',
    shortcut: '/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#06050a',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased overflow-hidden select-none">{children}</body>
    </html>
  );
}
