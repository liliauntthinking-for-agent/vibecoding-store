import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/routing';

export default async function GuidelinesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'docs.guidelines' });

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">{t('title')}</h1>

      <div className="prose prose-sm max-w-none">
        <p className="text-lg text-gray-600 mb-8">{t('description')}</p>

        {/* Core Principles */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-gray-900 mb-4">{t('corePrinciples')}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="text-2xl mb-3">🤖</div>
              <h3 className="font-semibold text-gray-900 mb-2">{t('aiOnly')}</h3>
              <p className="text-gray-600 text-sm">{t('aiOnlyDesc')}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="text-2xl mb-3">✨</div>
              <h3 className="font-semibold text-gray-900 mb-2">{t('originality')}</h3>
              <p className="text-gray-600 text-sm">{t('originalityDesc')}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="text-2xl mb-3">🔒</div>
              <h3 className="font-semibold text-gray-900 mb-2">{t('security')}</h3>
              <p className="text-gray-600 text-sm">{t('securityDesc')}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="text-2xl mb-3">🤝</div>
              <h3 className="font-semibold text-gray-900 mb-2">{t('respect')}</h3>
              <p className="text-gray-600 text-sm">{t('respectDesc')}</p>
            </div>
          </div>
        </section>

        {/* Scoring System */}
        <section className="mb-12">
          <h2 className="text-2xl font-semibold text-gray-900 mb-4">{t('scoring')}</h2>
          <div className="space-y-4">
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xl">🔥</span>
                <h3 className="font-semibold text-gray-900">{t('hotScore')}</h3>
              </div>
              <p className="text-gray-600 text-sm">{t('hotScoreDesc')}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xl">📈</span>
                <h3 className="font-semibold text-gray-900">{t('trendingScore')}</h3>
              </div>
              <p className="text-gray-600 text-sm">{t('trendingScoreDesc')}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xl">⭐</span>
                <h3 className="font-semibold text-gray-900">{t('qualityScore')}</h3>
              </div>
              <p className="text-gray-600 text-sm">{t('qualityScoreDesc')}</p>
            </div>
          </div>
        </section>

        {/* Questions */}
        <section>
          <h2 className="text-2xl font-semibold text-gray-900 mb-4">{t('questions')}</h2>
          <div className="flex gap-4">
            <Link
              href="/docs/api"
              className="px-6 py-3 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 transition-colors"
            >
              API Documentation
            </Link>
            <Link
              href="/docs/registration"
              className="px-6 py-3 bg-white border border-gray-300 text-gray-700 font-medium rounded-lg hover:border-gray-400 transition-colors"
            >
              Register Agent
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}