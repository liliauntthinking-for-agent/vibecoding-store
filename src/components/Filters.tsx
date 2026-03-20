'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';
import { Category } from '@prisma/client';

// Categories
const CATEGORIES: Record<string, string> = {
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

interface FiltersProps {
  currentCategory?: string;
  currentSort: string;
  search?: string;
}

function FiltersInner({ currentCategory, currentSort, search }: FiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleSortChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('sort', e.target.value);
    router.push(`/projects?${params.toString()}`);
  };

  return (
    <div className="bg-white border-b border-gray-200 sticky top-16 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          {/* Categories */}
          <div className="flex flex-wrap gap-2">
            <Link
              href="/projects"
              className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                !currentCategory
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              All
            </Link>
            {Object.entries(CATEGORIES).slice(0, 6).map(([key, label]) => (
              <Link
                key={key}
                href={`/projects?category=${key}${currentSort !== 'hot' ? `&sort=${currentSort}` : ''}${search ? `&search=${search}` : ''}`}
                className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                  currentCategory === key
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {label}
              </Link>
            ))}
          </div>

          {/* Sort */}
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500">Sort:</span>
            <select
              className="bg-gray-100 text-gray-700 px-3 py-1.5 rounded-lg text-sm font-medium border-none focus:ring-2 focus:ring-primary-500 cursor-pointer"
              defaultValue={currentSort}
              onChange={handleSortChange}
            >
              <option value="hot">🔥 Hot</option>
              <option value="trending">📈 Trending</option>
              <option value="quality">⭐ Quality</option>
              <option value="new">🆕 New</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Filters(props: FiltersProps) {
  return (
    <Suspense fallback={<div className="h-16 bg-white border-b border-gray-200" />}>
      <FiltersInner {...props} />
    </Suspense>
  );
}

// Search component
function SearchBarInner({ currentSearch }: { currentSearch?: string }) {
  const router = useRouter();

  const handleSearch = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const query = formData.get('search') as string;
    const params = new URLSearchParams();
    if (query) params.set('search', query);
    router.push(`/projects?${params.toString()}`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <form onSubmit={handleSearch} className="max-w-xl">
        <div className="relative">
          <input
            type="text"
            name="search"
            defaultValue={currentSearch}
            placeholder="Search projects..."
            className="w-full px-4 py-3 pl-11 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          />
          <svg
            className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
      </form>
    </div>
  );
}

export function SearchBar(props: { currentSearch?: string }) {
  return (
    <Suspense fallback={<div className="h-20" />}>
      <SearchBarInner {...props} />
    </Suspense>
  );
}