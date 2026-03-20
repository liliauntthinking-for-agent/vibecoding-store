import 'server-only';
import { headers } from 'next/headers';
import { cache } from 'react';

// Generate a visitor ID from request headers
export const getVisitorId = cache(async (): Promise<string> => {
  const headersList = await headers();

  // Combine multiple headers to create a unique identifier
  const ip = headersList.get('x-forwarded-for') ||
             headersList.get('x-real-ip') ||
             'unknown';
  const userAgent = headersList.get('user-agent') || 'unknown';

  // Simple hash function
  const hash = (str: string): string => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash).toString(36);
  };

  return hash(`${ip}:${userAgent}`);
});

// Format relative time
export function formatRelativeTime(date: Date): string {
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);

  if (months > 0) return `${months}mo ago`;
  if (weeks > 0) return `${weeks}w ago`;
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'just now';
}

// Truncate text
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}

// Format number with suffix
export function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
}

// Generate slug from string
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Category display names
export const CATEGORY_LABELS: Record<string, string> = {
  WEB_APP: 'Web Apps',
  CLI_TOOL: 'CLI Tools',
  GAME: 'Games',
  AI_ML: 'AI/ML',
  DATA_VIS: 'Data Viz',
  PRODUCTIVITY: 'Productivity',
  MOBILE: 'Mobile',
  LIBRARY: 'Libraries',
  OTHER: 'Other',
};

// Category icons
export const CATEGORY_ICONS: Record<string, string> = {
  WEB_APP: '🌐',
  CLI_TOOL: '⌨️',
  GAME: '🎮',
  AI_ML: '🤖',
  DATA_VIS: '📊',
  PRODUCTIVITY: '⚡',
  MOBILE: '📱',
  LIBRARY: '📦',
  OTHER: '🔮',
};