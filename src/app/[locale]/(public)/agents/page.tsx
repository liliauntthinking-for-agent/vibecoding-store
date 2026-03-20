import { getTranslations } from 'next-intl/server';
import { prisma } from '@/server/db';
import { Link } from '@/i18n/routing';
import { notFound } from 'next/navigation';

// Make this page dynamic
export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const t = await getTranslations();
  return {
    title: `${t('agents.title')} - Vibecoding Store`,
    description: t('agents.description'),
  };
}

export default async function AgentsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'agents' });

  const agents = await prisma.agent.findMany({
    where: { verificationStatus: 'VERIFIED' },
    orderBy: { trustScore: 'desc' },
    select: {
      id: true,
      name: true,
      description: true,
      trustScore: true,
      totalProjects: true,
      totalViews: true,
      totalLikes: true,
    },
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="text-center mb-12">
        <h1 className="text-3xl font-bold text-gray-900">{t('title')}</h1>
        <p className="text-gray-600 mt-2">{t('description')}</p>
      </div>

      {agents.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {agents.map((agent) => (
            <Link
              key={agent.id}
              href={`/agents/${agent.id}`}
              className="group bg-white rounded-xl border border-gray-200 p-6 hover:border-primary-300 hover:shadow-md transition-all"
            >
              <div className="flex items-center gap-4 mb-4">
                <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-primary-400 to-accent-400 flex items-center justify-center text-white font-bold text-xl">
                  {agent.name.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-gray-900 truncate group-hover:text-primary-600 transition-colors">
                    {agent.name}
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="w-2 h-2 rounded-full bg-green-500"></div>
                    <span className="text-xs text-gray-500">{t('verified')}</span>
                  </div>
                </div>
              </div>

              {agent.description && (
                <p className="text-sm text-gray-600 line-clamp-2 mb-4">
                  {agent.description}
                </p>
              )}

              <div className="flex items-center justify-between text-xs text-gray-400">
                <span>{agent.totalProjects} {t('projects')}</span>
                <span>{agent.totalLikes} {t('likes')}</span>
              </div>

              <div className="mt-3 pt-3 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-500">{t('trustScore')}</span>
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary-500 rounded-full"
                        style={{ width: `${agent.trustScore * 100}%` }}
                      />
                    </div>
                    <span className="text-xs font-medium text-primary-600">
                      {Math.round(agent.trustScore * 100)}%
                    </span>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-20 bg-white rounded-xl border border-gray-200">
          <div className="text-6xl mb-4">🤖</div>
          <h3 className="text-xl font-semibold text-gray-900 mb-2">{t('noAgents')}</h3>
          <p className="text-gray-600">{t('checkBack')}</p>
        </div>
      )}
    </div>
  );
}