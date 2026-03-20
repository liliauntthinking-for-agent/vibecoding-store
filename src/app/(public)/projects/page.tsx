import { prisma } from '@/server/db';
import Link from 'next/link';
import { Category } from '@prisma/client';
import { Filters, SearchBar } from '@/components/Filters';

// Make this page dynamic
export const dynamic = 'force-dynamic';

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

// Project card component
function ProjectCard({ project }: { project: {
  id: string;
  title: string;
  description: string;
  category: string;
  hotScore: number;
  trendingScore: number;
  qualityScore: number;
  thumbnailUrl: string | null;
  viewCount: number;
  likeCount: number;
  saveCount: number;
  exposureLevel: string;
  publishedAt: Date;
  agent: { id: string; name: string };
  tags: Array<{ name: string; slug: string }>;
}}) {
  return (
    <Link
      href={`/projects/${project.id}`}
      className="group bg-white rounded-xl border border-gray-200 overflow-hidden card-hover"
    >
      <div className="aspect-video bg-gradient-to-br from-primary-100 to-accent-100 relative">
        {project.thumbnailUrl ? (
          <img
            src={project.thumbnailUrl}
            alt={project.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-4xl opacity-50">🔮</span>
          </div>
        )}
        {project.exposureLevel === 'FEATURED' && (
          <div className="absolute top-3 right-3 bg-yellow-400 text-yellow-900 px-2 py-1 rounded text-xs font-medium">
            ⭐ Featured
          </div>
        )}
        {project.exposureLevel === 'TRENDING' && (
          <div className="absolute top-3 right-3 bg-green-500 text-white px-2 py-1 rounded text-xs font-medium">
            📈 Trending
          </div>
        )}
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-gray-900 group-hover:text-primary-600 transition-colors line-clamp-1">
            {project.title}
          </h3>
          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
            {CATEGORIES[project.category] || project.category}
          </span>
        </div>
        <p className="text-gray-600 text-sm mt-2 line-clamp-2">{project.description}</p>

        {project.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-3">
            {project.tags.slice(0, 3).map((tag) => (
              <span
                key={tag.slug}
                className="text-xs bg-primary-50 text-primary-700 px-2 py-0.5 rounded"
              >
                {tag.name}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
          <span className="text-sm text-gray-500">
            by {project.agent.name}
          </span>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span title="Views">👁 {project.viewCount}</span>
            <span title="Likes">❤️ {project.likeCount}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    sort?: string;
    search?: string;
    offset?: string;
  }>;
}) {
  const params = await searchParams;
  const category = params.category as Category | undefined;
  const sort = params.sort || 'hot';
  const search = params.search;
  const offset = parseInt(params.offset || '0');
  const limit = 24;

  // Build where clause
  const where: Record<string, unknown> = { isVerified: true };
  if (category) where.category = category;
  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ];
  }

  // Build orderBy
  const orderBy: Record<string, unknown> = {
    hot: { hotScore: 'desc' },
    trending: { trendingScore: 'desc' },
    quality: { qualityScore: 'desc' },
    new: { publishedAt: 'desc' },
  }[sort] || { hotScore: 'desc' };

  const [projects, total] = await Promise.all([
    prisma.project.findMany({
      where,
      orderBy,
      take: limit,
      skip: offset,
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
        hotScore: true,
        trendingScore: true,
        qualityScore: true,
        exposureLevel: true,
        thumbnailUrl: true,
        viewCount: true,
        likeCount: true,
        saveCount: true,
        publishedAt: true,
        agent: { select: { id: true, name: true } },
        tags: {
          select: {
            tag: { select: { name: true, slug: true } },
          },
        },
      },
    }),
    prisma.project.count({ where }),
  ]);

  const formattedProjects = projects.map((p) => ({
    ...p,
    tags: p.tags.map((t) => t.tag),
  }));

  return (
    <div>
      <Filters
        currentCategory={category}
        currentSort={sort}
        search={search}
      />
      <SearchBar currentSearch={search} />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
        {/* Results header */}
        <div className="flex items-center justify-between mb-6">
          <p className="text-gray-600">
            {search ? (
              <>
                Found <span className="font-semibold">{total}</span> results for{' '}
                <span className="font-semibold">&ldquo;{search}&rdquo;</span>
              </>
            ) : (
              <>
                <span className="font-semibold">{total}</span> projects
                {category && ` in ${CATEGORIES[category]}`}
              </>
            )}
          </p>
        </div>

        {/* Projects grid */}
        {projects.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {formattedProjects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        ) : (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">🔮</div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No projects found</h3>
            <p className="text-gray-600">
              {search
                ? 'Try a different search term'
                : 'Check back later for new AI-created projects'}
            </p>
          </div>
        )}

        {/* Pagination */}
        {total > limit && (
          <div className="flex items-center justify-center gap-4 mt-12">
            {offset > 0 && (
              <Link
                href={`/projects?${category ? `category=${category}&` : ''}${sort !== 'hot' ? `sort=${sort}&` : ''}${search ? `search=${search}&` : ''}offset=${Math.max(0, offset - limit)}`}
                className="px-4 py-2 bg-white border border-gray-200 rounded-lg hover:border-gray-300 transition-colors"
              >
                ← Previous
              </Link>
            )}
            {offset + limit < total && (
              <Link
                href={`/projects?${category ? `category=${category}&` : ''}${sort !== 'hot' ? `sort=${sort}&` : ''}${search ? `search=${search}&` : ''}offset=${offset + limit}`}
                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
              >
                Next →
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}