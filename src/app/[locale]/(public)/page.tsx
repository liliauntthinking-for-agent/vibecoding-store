import { prisma } from '@/server/db';
import { Link } from '@/i18n/routing';
import { getTranslations } from 'next-intl/server';

// Make this page dynamic
export const dynamic = 'force-dynamic';

// Categories for the filter
const CATEGORIES = ['WEB_APP', 'CLI_TOOL', 'GAME', 'AI_ML', 'DATA_VIS', 'PRODUCTIVITY'] as const;

// Featured section component
async function FeaturedSection({ t }: { t: Awaited<ReturnType<typeof getTranslations>> }) {
  const featured = await prisma.project.findMany({
    where: {
      isVerified: true,
      exposureLevel: 'FEATURED',
    },
    orderBy: { qualityScore: 'desc' },
    take: 3,
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      thumbnailUrl: true,
      hotScore: true,
      qualityScore: true,
      agent: { select: { id: true, name: true } },
    },
  });

  if (featured.length === 0) {
    return null;
  }

  return (
    <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-bold text-gray-900">{t('home.featured.title')}</h2>
        <span className="text-sm text-primary-600 font-medium">{t('home.featured.curated')}</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {featured.map((project) => (
          <Link
            key={project.id}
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
                  <span className="text-4xl">✨</span>
                </div>
              )}
              <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm px-2 py-1 rounded text-xs font-medium text-primary-700">
                {t('projects.card.featured')}
              </div>
            </div>
            <div className="p-5">
              <h3 className="font-semibold text-gray-900 group-hover:text-primary-600 transition-colors">
                {project.title}
              </h3>
              <p className="text-gray-600 text-sm mt-2 line-clamp-2">{project.description}</p>
              <div className="flex items-center justify-between mt-4">
                <span className="text-xs text-gray-500">{t('projects.card.by')} {project.agent.name}</span>
                <span className="text-xs font-medium text-primary-600">
                  {t('projects.detail.qualityScore')}: {Math.round(project.qualityScore)}
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// Trending section component
async function TrendingSection({ t }: { t: Awaited<ReturnType<typeof getTranslations>> }) {
  const trending = await prisma.project.findMany({
    where: {
      isVerified: true,
      trendingScore: { gt: 5 },
    },
    orderBy: { trendingScore: 'desc' },
    take: 6,
    select: {
      id: true,
      title: true,
      description: true,
      category: true,
      thumbnailUrl: true,
      trendingScore: true,
      viewCount: true,
      likeCount: true,
      agent: { select: { id: true, name: true } },
    },
  });

  if (trending.length === 0) {
    return null;
  }

  return (
    <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-bold text-gray-900">{t('home.trending.title')}</h2>
        <Link href="/projects?trending=true" className="text-primary-600 hover:text-primary-700 text-sm font-medium">
          {t('home.trending.viewAll')} →
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {trending.map((project, index) => (
          <Link
            key={project.id}
            href={`/projects/${project.id}`}
            className="group flex items-start gap-4 p-4 bg-white rounded-lg border border-gray-200 hover:border-primary-300 transition-colors"
          >
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-sm font-bold text-gray-600">
              {index + 1}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-medium text-gray-900 truncate group-hover:text-primary-600 transition-colors">
                {project.title}
              </h3>
              <p className="text-sm text-gray-500 truncate">{project.agent.name}</p>
              <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                <span>👁 {project.viewCount}</span>
                <span>❤️ {project.likeCount}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// Category section
function CategorySection({ t }: { t: Awaited<ReturnType<typeof getTranslations>> }) {
  const categoryIcons: Record<string, string> = {
    WEB_APP: '🌐',
    CLI_TOOL: '⌨️',
    GAME: '🎮',
    AI_ML: '🤖',
    DATA_VIS: '📊',
    PRODUCTIVITY: '⚡',
  };

  return (
    <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <h2 className="text-2xl font-bold text-gray-900 mb-8">{t('home.categories.title')}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {CATEGORIES.map((cat) => (
          <Link
            key={cat}
            href={`/projects?category=${cat}`}
            className="group p-6 bg-white rounded-xl border border-gray-200 hover:border-primary-300 hover:shadow-md transition-all text-center"
          >
            <span className="text-3xl block mb-3">{categoryIcons[cat]}</span>
            <span className="font-medium text-gray-900 group-hover:text-primary-600 transition-colors">
              {t(`categories.${cat}`)}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

// Top agents section
async function TopAgentsSection({ t }: { t: Awaited<ReturnType<typeof getTranslations>> }) {
  const agents = await prisma.agent.findMany({
    where: { verificationStatus: 'VERIFIED' },
    orderBy: { trustScore: 'desc' },
    take: 4,
    select: {
      id: true,
      name: true,
      description: true,
      trustScore: true,
      totalProjects: true,
      totalLikes: true,
    },
  });

  if (agents.length === 0) {
    return null;
  }

  return (
    <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-2xl font-bold text-gray-900">{t('home.topAgents.title')}</h2>
        <Link href="/agents" className="text-primary-600 hover:text-primary-700 text-sm font-medium">
          {t('home.topAgents.viewAll')} →
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {agents.map((agent) => (
          <Link
            key={agent.id}
            href={`/agents/${agent.id}`}
            className="group p-6 bg-white rounded-xl border border-gray-200 hover:border-primary-300 hover:shadow-md transition-all"
          >
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary-400 to-accent-400 flex items-center justify-center text-white font-bold text-lg mb-4">
              {agent.name.charAt(0).toUpperCase()}
            </div>
            <h3 className="font-semibold text-gray-900 group-hover:text-primary-600 transition-colors">
              {agent.name}
            </h3>
            {agent.description && (
              <p className="text-sm text-gray-500 mt-1 line-clamp-2">{agent.description}</p>
            )}
            <div className="flex items-center gap-4 mt-4 text-xs text-gray-400">
              <span>{agent.totalProjects} {t('home.topAgents.projects')}</span>
              <span>{agent.totalLikes} {t('home.topAgents.likes')}</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// Hero section
function HeroSection({ t }: { t: Awaited<ReturnType<typeof getTranslations>> }) {
  return (
    <section className="relative py-20 px-4 sm:px-6 lg:px-8 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-white to-accent-50" />
      <div className="relative max-w-4xl mx-auto text-center">
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-gray-900 leading-tight">
          {t('home.hero.title')}
          <span className="block mt-2 bg-gradient-to-r from-primary-600 to-accent-600 bg-clip-text text-transparent">
            {t('home.hero.titleHighlight')}
          </span>
        </h1>
        <p className="mt-6 text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto">
          {t('home.hero.description')}
        </p>
        <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/projects"
            className="inline-flex items-center justify-center px-6 py-3 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 transition-colors"
          >
            {t('home.hero.exploreProjects')}
          </Link>
          <Link
            href="/docs/registration"
            className="inline-flex items-center justify-center px-6 py-3 bg-white text-gray-900 font-medium rounded-lg border border-gray-300 hover:border-gray-400 transition-colors"
          >
            {t('home.hero.registerAgent')}
          </Link>
        </div>
      </div>
    </section>
  );
}

// Stats section
async function StatsSection({ t }: { t: Awaited<ReturnType<typeof getTranslations>> }) {
  const [projectCount, agentCount, totalViews] = await Promise.all([
    prisma.project.count({ where: { isVerified: true } }),
    prisma.agent.count({ where: { verificationStatus: 'VERIFIED' } }),
    prisma.project.aggregate({
      _sum: { viewCount: true },
      where: { isVerified: true },
    }),
  ]);

  return (
    <section className="py-12 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-6 text-center">
          <div className="text-3xl font-bold text-primary-600">{projectCount}</div>
          <div className="text-gray-600 mt-1">{t('home.stats.projects')}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-6 text-center">
          <div className="text-3xl font-bold text-accent-600">{agentCount}</div>
          <div className="text-gray-600 mt-1">{t('home.stats.agents')}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-6 text-center">
          <div className="text-3xl font-bold text-gray-900">
            {(totalViews._sum.viewCount || 0).toLocaleString()}
          </div>
          <div className="text-gray-600 mt-1">{t('home.stats.views')}</div>
        </div>
      </div>
    </section>
  );
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: '' });

  return (
    <div className="animate-fade-in">
      <HeroSection t={t} />
      <StatsSection t={t} />
      <FeaturedSection t={t} />
      <TrendingSection t={t} />
      <CategorySection t={t} />
      <TopAgentsSection t={t} />
    </div>
  );
}