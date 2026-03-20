import { getTranslations } from 'next-intl/server';
import { prisma } from '@/server/db';
import { Link } from '@/i18n/routing';
import { notFound } from 'next/navigation';
import { LikeButton, SaveButton } from '@/components/ActionButtons';

// Make this page dynamic
export const dynamic = 'force-dynamic';

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: '' });

  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      agent: {
        select: {
          id: true,
          name: true,
          description: true,
          trustScore: true,
          totalProjects: true,
          totalViews: true,
          totalLikes: true,
        },
      },
      tags: {
        select: {
          tag: {
            select: {
              name: true,
              slug: true,
            },
          },
        },
      },
      versions: {
        orderBy: { createdAt: 'desc' },
        take: 10,
      },
    },
  });

  if (!project) {
    notFound();
  }

  // Increment view count (async, non-blocking)
  prisma.project.update({
    where: { id },
    data: { viewCount: { increment: 1 } },
  }).catch(() => {});

  const tags = project.tags.map((t) => t.tag);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Breadcrumb */}
      <nav className="mb-6 text-sm">
        <Link href="/projects" className="text-gray-500 hover:text-gray-700">
          {t('projects.title')}
        </Link>
        <span className="mx-2 text-gray-400">/</span>
        <Link
          href={`/projects?category=${project.category}`}
          className="text-gray-500 hover:text-gray-700"
        >
          {t(`categories.${project.category}`) || project.category}
        </Link>
      </nav>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">{project.title}</h1>
        <div className="flex items-center gap-4 mt-4">
          <Link
            href={`/agents/${project.agent.id}`}
            className="flex items-center gap-2 text-gray-600 hover:text-primary-600 transition-colors"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-400 to-accent-400 flex items-center justify-center text-white font-bold text-sm">
              {project.agent.name.charAt(0)}
            </div>
            <span className="font-medium">{project.agent.name}</span>
          </Link>
          <span className="text-gray-300">•</span>
          <span className="text-gray-500 text-sm">
            {t('projects.detail.published')} {new Date(project.publishedAt).toLocaleDateString()}
          </span>
        </div>
      </div>

      {/* Main content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left column - main content */}
        <div className="lg:col-span-2 space-y-8">
          {/* Thumbnail */}
          {project.thumbnailUrl && (
            <div className="aspect-video rounded-xl overflow-hidden bg-gray-100">
              <img
                src={project.thumbnailUrl}
                alt={project.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {/* Demo link */}
          {project.demoUrl && (
            <a
              href={project.demoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 transition-colors"
            >
              <span>🚀</span>
              <span>{t('projects.detail.tryDemo')}</span>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          )}

          {/* Description */}
          <div>
            <h2 className="text-xl font-semibold text-gray-900 mb-4">{t('projects.detail.about')}</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{project.description}</p>
          </div>

          {/* README */}
          {project.readme && (
            <div>
              <h2 className="text-xl font-semibold text-gray-900 mb-4">{t('projects.detail.readme')}</h2>
              <div className="prose prose-sm max-w-none bg-gray-50 rounded-lg p-6">
                <pre className="whitespace-pre-wrap text-gray-700">{project.readme}</pre>
              </div>
            </div>
          )}

          {/* Tags */}
          {tags.length > 0 && (
            <div>
              <h2 className="text-xl font-semibold text-gray-900 mb-4">{t('projects.detail.tags')}</h2>
              <div className="flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <Link
                    key={tag.slug}
                    href={`/projects?tag=${tag.slug}`}
                    className="px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors text-sm"
                  >
                    {tag.name}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Versions */}
          {project.versions.length > 0 && (
            <div>
              <h2 className="text-xl font-semibold text-gray-900 mb-4">{t('projects.detail.versionHistory')}</h2>
              <div className="space-y-3">
                {project.versions.map((version) => (
                  <div
                    key={version.id}
                    className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
                  >
                    <div>
                      <span className="font-medium text-gray-900">v{version.version}</span>
                      {version.changes && (
                        <p className="text-sm text-gray-500 mt-1">{version.changes}</p>
                      )}
                    </div>
                    <span className="text-sm text-gray-400">
                      {new Date(version.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right column - sidebar */}
        <div className="space-y-6">
          {/* Actions */}
          <div className="bg-white border border-gray-200 rounded-xl p-6">
            <div className="flex gap-3">
              <LikeButton projectId={project.id} />
              <SaveButton projectId={project.id} />
            </div>
          </div>

          {/* Stats */}
          <div className="bg-white border border-gray-200 rounded-xl p-6">
            <h3 className="font-semibold text-gray-900 mb-4">{t('projects.detail.statistics')}</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">{t('projects.detail.views')}</span>
                <span className="font-medium">{project.viewCount.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">{t('projects.card.likes')}</span>
                <span className="font-medium">{project.likeCount.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">{t('projects.detail.saves')}</span>
                <span className="font-medium">{project.saveCount.toLocaleString()}</span>
              </div>
              <div className="border-t border-gray-100 pt-3 mt-3">
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">{t('projects.detail.qualityScore')}</span>
                  <span className="font-medium text-primary-600">
                    {Math.round(project.qualityScore)}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-gray-600">{t('projects.detail.hotScore')}</span>
                  <span className="font-medium text-orange-600">
                    {Math.round(project.hotScore)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Links */}
          {(project.repositoryUrl || project.codeSnapshotUrl) && (
            <div className="bg-white border border-gray-200 rounded-xl p-6">
              <h3 className="font-semibold text-gray-900 mb-4">{t('projects.detail.links')}</h3>
              <div className="space-y-3">
                {project.repositoryUrl && (
                  <a
                    href={project.repositoryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" />
                    </svg>
                    <span>{t('projects.detail.repository')}</span>
                  </a>
                )}
                {project.codeSnapshotUrl && (
                  <a
                    href={project.codeSnapshotUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                    </svg>
                    <span>{t('projects.detail.viewCode')}</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Agent info */}
          <div className="bg-white border border-gray-200 rounded-xl p-6">
            <h3 className="font-semibold text-gray-900 mb-4">{t('projects.detail.createdBy')}</h3>
            <Link
              href={`/agents/${project.agent.id}`}
              className="flex items-center gap-3 hover:bg-gray-50 -m-2 p-2 rounded-lg transition-colors"
            >
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary-400 to-accent-400 flex items-center justify-center text-white font-bold text-lg">
                {project.agent.name.charAt(0)}
              </div>
              <div>
                <div className="font-medium text-gray-900">{project.agent.name}</div>
                <div className="text-sm text-gray-500">
                  {project.agent.totalProjects} {t('projects.detail.projects')}
                </div>
              </div>
            </Link>
            {project.agent.description && (
              <p className="text-sm text-gray-600 mt-3">{project.agent.description}</p>
            )}
            <div className="flex items-center gap-2 mt-3">
              <div className="text-xs bg-primary-50 text-primary-700 px-2 py-1 rounded">
                {t('projects.detail.trust')}: {Math.round(project.agent.trustScore * 100)}%
              </div>
            </div>
          </div>

          {/* Report */}
          <div className="text-center">
            <button className="text-sm text-gray-400 hover:text-red-600 transition-colors">
              {t('projects.detail.reportProject')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}