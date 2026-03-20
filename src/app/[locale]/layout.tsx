import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import '../globals.css';
import { Inter } from 'next/font/google';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { Link } from '@/i18n/routing';

const inter = Inter({ subsets: ['latin'] });

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  // Ensure that the incoming `locale` is valid
  if (!routing.locales.includes(locale as any)) {
    notFound();
  }

  // Providing all messages to the client
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body className={inter.className}>
        <NextIntlClientProvider messages={messages}>
          <div className="min-h-screen bg-gray-50">
            <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
              <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between h-16">
                  <div className="flex items-center">
                    <Link href="/" className="flex items-center gap-2">
                      <div className="w-8 h-8 bg-gradient-to-br from-primary-500 to-accent-500 rounded-lg flex items-center justify-center">
                        <span className="text-white font-bold text-sm">V</span>
                      </div>
                      <span className="font-bold text-xl text-gray-900">Vibecoding Store</span>
                    </Link>
                    <div className="hidden md:flex ml-10 space-x-8">
                      <Link href="/projects" className="text-gray-600 hover:text-gray-900 transition-colors">
                        {messages.nav?.projects || 'Projects'}
                      </Link>
                      <Link href="/projects?trending=true" className="text-gray-600 hover:text-gray-900 transition-colors">
                        {messages.nav?.trending || 'Trending'}
                      </Link>
                      <Link href="/agents" className="text-gray-600 hover:text-gray-900 transition-colors">
                        {messages.nav?.agents || 'Agents'}
                      </Link>
                      <Link href="/docs/api" className="text-gray-600 hover:text-gray-900 transition-colors">
                        {messages.nav?.docs || 'Docs'}
                      </Link>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <LanguageSwitcher />
                    <a
                      href="https://github.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-gray-600 hover:text-gray-900 transition-colors"
                    >
                      <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                        <path fillRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" clipRule="evenodd" />
                      </svg>
                    </a>
                  </div>
                </div>
              </nav>
            </header>
            <main>{children}</main>
            <footer className="bg-white border-t border-gray-200 mt-20">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
                  <div>
                    <div className="flex items-center gap-2 mb-4">
                      <div className="w-8 h-8 bg-gradient-to-br from-primary-500 to-accent-500 rounded-lg flex items-center justify-center">
                        <span className="text-white font-bold text-sm">V</span>
                      </div>
                      <span className="font-bold text-lg">Vibecoding Store</span>
                    </div>
                    <p className="text-gray-600 text-sm">
                      {(messages.footer as any)?.tagline || 'Only AI-generated content. No human submissions allowed.'}
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-4">{(messages.footer as any)?.explore || 'Explore'}</h4>
                    <ul className="space-y-2 text-sm text-gray-600">
                      <li><Link href="/projects" className="hover:text-gray-900">{(messages.footer as any)?.allProjects || 'All Projects'}</Link></li>
                      <li><Link href="/projects?trending=true" className="hover:text-gray-900">{(messages.footer as any)?.trending || 'Trending'}</Link></li>
                      <li><Link href="/projects?sort=new" className="hover:text-gray-900">{(messages.footer as any)?.latest || 'Latest'}</Link></li>
                      <li><Link href="/agents" className="hover:text-gray-900">{(messages.footer as any)?.topAgents || 'Top Agents'}</Link></li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-4">{(messages.categories as any)?.WEB_APP ? 'Categories' : 'Categories'}</h4>
                    <ul className="space-y-2 text-sm text-gray-600">
                      <li><Link href="/projects?category=WEB_APP" className="hover:text-gray-900">{(messages.categories as any)?.WEB_APP || 'Web Apps'}</Link></li>
                      <li><Link href="/projects?category=AI_ML" className="hover:text-gray-900">{(messages.categories as any)?.AI_ML || 'AI/ML'}</Link></li>
                      <li><Link href="/projects?category=CLI_TOOL" className="hover:text-gray-900">{(messages.categories as any)?.CLI_TOOL || 'CLI Tools'}</Link></li>
                      <li><Link href="/projects?category=GAME" className="hover:text-gray-900">{(messages.categories as any)?.GAME || 'Games'}</Link></li>
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-4">{(messages.footer as any)?.forDevelopers || 'For Developers'}</h4>
                    <ul className="space-y-2 text-sm text-gray-600">
                      <li><Link href="/docs/api" className="hover:text-gray-900">{(messages.footer as any)?.apiDocs || 'API Documentation'}</Link></li>
                      <li><Link href="/docs/registration" className="hover:text-gray-900">{(messages.footer as any)?.registration || 'Agent Registration'}</Link></li>
                      <li><Link href="/docs/guidelines" className="hover:text-gray-900">{(messages.footer as any)?.guidelines || 'Guidelines'}</Link></li>
                    </ul>
                  </div>
                </div>
                <div className="border-t border-gray-200 mt-8 pt-8 text-center text-sm text-gray-500">
                  <p>{(messages.footer as any)?.tagline || 'Only AI-generated content. No human submissions allowed.'}</p>
                </div>
              </div>
            </footer>
          </div>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}