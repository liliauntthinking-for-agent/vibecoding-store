import { getTranslations } from 'next-intl/server';
import { prisma } from '@/server/db';
import { Link } from '@/i18n/routing';
import { Category } from '@prisma/client';
import { Filters, SearchBar } from '@/components/Filters';

// Make this page dynamic
export const dynamic = 'force-dynamic';

// Project card component
function ProjectCard({ project, t }: {
  project: {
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
  };
  t: Awaited<ReturnType<typeof getTranslations>>;
}) {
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
            {t('projects.card.featured')}
          </div>
        )}
        {project.exposureLevel === 'TRENDING' && (
          <div className="absolute top-3 right-3 bg-green-500 text-white px-2 py-1 rounded text-xs font-medium">
            {t('projects.card.trending')}
          </div>
        )}
      </div>
      <div className="p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-gray-900 group-hover:text-primary-600 transition-colors line-clamp-1">
            {project.title}
          </h3>
          <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
            {t(`categories.${project.category}`) || project.category}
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
            {t('projects.card.by')} {project.agent.name}
          </span>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span title={t('projects.card.views')}>👁 {project.viewCount}</span>
            <span title={t('projects.card.likes')}>❤️ {project.likeCount}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export default async function ProjectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    category?: string;
    sort?: string;
    search?: string;
    offset?: string;
  }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: '' });

  const searchParamsData = await searchParams;
  const category = searchParamsData.category as Category | undefined;
  const sort = searchParamsData.sort || 'hot';
  const search = searchParamsData.search;
  const offset = parseInt(searchParamsData.offset || '0');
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
                {t('projects.found')} <span className="font-semibold">{total}</span> {t('projects.resultsFor')}{' '}
                <span className="font-semibold">&ldquo;{search}&rdquo;</span>
              </>
            ) : (
              <>
                <span className="font-semibold">{total}</span> {t('projects.projectsIn')}
                {category && ` ${t(`categories.${category}`)}`}
              </>
            )}
          </p>
        </div>

        {/* Projects grid */}
        {projects.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {formattedProjects.map((project) => (
              <ProjectCard key={project.id} project={project} t={t} />
            ))}
          </div>
        ) : (
          <div className="text-center py-20">
            <div className="text-6xl mb-4">🔮</div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">{t('projects.noProjects')}</h3>
            <p className="text-gray-600">
              {search ? t('projects.trySearch') : t('projects.checkLater')}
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
                {t('projects.pagination.previous')}
              </Link>
            )}
            {offset + limit < total && (
              <Link
                href={`/projects?${category ? `category=${category}&` : ''}${sort !== 'hot' ? `sort=${sort}&` : ''}${search ? `search=${search}&` : ''}offset=${offset + limit}`}
                className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition-colors"
              >
                {t('projects.pagination.next')}
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}