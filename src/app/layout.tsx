import type { Metadata, Viewport } from 'next';
import { Cinzel, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const cinzel = Cinzel({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-gothic',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'GitNecromancer — Interactive Codebase Graveyard & Kiro MCP Resurrection Studio',
  description:
    'Transform any Git repository into an interactive gothic graveyard of deleted functions, files, and branches — with one-click Kiro MCP dead-code resurrection.',
  keywords: ['Git', 'Code Archaeology', 'Kiro', 'MCP', 'Dead Code', 'AST', 'Kiroween 2026'],
};

export const viewport: Viewport = {
  themeColor: '#090710',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${cinzel.variable} ${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased overflow-hidden select-none">{children}</body>
    </html>
  );
}
