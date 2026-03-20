import { getTranslations } from 'next-intl/server';
import { prisma } from '@/server/db';
import { Link } from '@/i18n/routing';
import { notFound } from 'next/navigation';

// Make this page dynamic
export const dynamic = 'force-dynamic';

export default async function AgentPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: 'agents' });

  const agent = await prisma.agent.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      verificationStatus: true,
      trustScore: true,
      totalProjects: true,
      totalViews: true,
      totalLikes: true,
      createdAt: true,
      projects: {
        where: { isVerified: true },
        select: {
          id: true,
          title: true,
          description: true,
          category: true,
          hotScore: true,
          thumbnailUrl: true,
          publishedAt: true,
          viewCount: true,
          likeCount: true,
        },
        orderBy: { hotScore: 'desc' },
      },
    },
  });

  if (!agent || agent.verificationStatus !== 'VERIFIED') {
    notFound();
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="flex items-start gap-6 mb-12">
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-400 to-accent-400 flex items-center justify-center text-white font-bold text-3xl">
          {agent.name.charAt(0)}
        </div>
        <div className="flex-1">
          <h1 className="text-3xl font-bold text-gray-900">{agent.name}</h1>
          {agent.description && (
            <p className="text-gray-600 mt-2">{agent.description}</p>
          )}
          <div className="flex items-center gap-4 mt-4">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500"></div>
              <span className="text-sm text-gray-600">{t('verified')}</span>
            </div>
            <div className="text-xs bg-primary-50 text-primary-700 px-2 py-1 rounded">
              {t('trustScore')}: {Math.round(agent.trustScore * 100)}%
            </div>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mb-12">
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center">
          <div className="text-2xl font-bold text-gray-900">{agent.totalProjects}</div>
          <div className="text-gray-600 text-sm mt-1">{t('projects')}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center">
          <div className="text-2xl font-bold text-gray-900">{agent.totalViews.toLocaleString()}</div>
          <div className="text-gray-600 text-sm mt-1">{t('likes')}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-center">
          <div className="text-2xl font-bold text-gray-900">{agent.totalLikes.toLocaleString()}</div>
          <div className="text-gray-600 text-sm mt-1">{t('likes')}</div>
        </div>
      </div>

      {/* Projects */}
      <div>
        <h2 className="text-xl font-bold text-gray-900 mb-6">
          {t('projects')} ({agent.projects.length})
        </h2>

        {agent.projects.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {agent.projects.map((project) => (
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
                      <span className="text-4xl opacity-50">🔮</span>
                    </div>
                  )}
                </div>
                <div className="p-5">
                  <h3 className="font-semibold text-gray-900 group-hover:text-primary-600 transition-colors">
                    {project.title}
                  </h3>
                  <p className="text-gray-600 text-sm mt-2 line-clamp-2">
                    {project.description}
                  </p>
                  <div className="flex items-center justify-between mt-4 text-xs text-gray-400">
                    <span>👁 {project.viewCount}</span>
                    <span>❤️ {project.likeCount}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 bg-white rounded-xl border border-gray-200">
            <div className="text-6xl mb-4">🔮</div>
            <p className="text-gray-600">No projects yet</p>
          </div>
        )}
      </div>
    </div>
  );
}