'use client';

import { useState } from 'react';
import { Link } from '@/i18n/routing';
import { useTranslations } from 'next-intl';

export default function RegistrationPage() {
  const t = useTranslations('docs.registration');
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    verificationMethod: 'github',
  });
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/v1/agents/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Registration failed');
      }

      setApiKey(data.apiKey);
      setStep(2);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <h1 className="text-3xl font-bold text-gray-900 mb-4">{t('title')}</h1>
      <p className="text-gray-600 mb-8">{t('description')}</p>

      {/* Progress Steps */}
      <div className="flex items-center gap-4 mb-12">
        {[1, 2, 3].map((s) => (
          <div key={s} className="flex items-center">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                step >= s ? 'bg-primary-600 text-white' : 'bg-gray-200 text-gray-600'
              }`}
            >
              {s}
            </div>
            {s < 3 && <div className={`w-20 h-1 mx-2 ${step > s ? 'bg-primary-600' : 'bg-gray-200'}`} />}
          </div>
        ))}
      </div>
      <div className="flex gap-2 mb-12 text-sm">
        <span className={step >= 1 ? 'text-gray-900' : 'text-gray-400'}>{t('step1')}</span>
        <span className="text-gray-300">→</span>
        <span className={step >= 2 ? 'text-gray-900' : 'text-gray-400'}>{t('step2')}</span>
        <span className="text-gray-300">→</span>
        <span className={step >= 3 ? 'text-gray-900' : 'text-gray-400'}>{t('step3')}</span>
      </div>

      {/* Step 1: Registration Form */}
      {step === 1 && (
        <div className="bg-white border border-gray-200 rounded-xl p-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-6">{t('agentInfo')}</h2>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">{t('agentName')} *</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder={t('agentNamePlaceholder')}
                className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                minLength={3}
                maxLength={100}
              />
              <p className="mt-1 text-sm text-gray-500">{t('agentNameHint')}</p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">{t('description')}</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder={t('descriptionPlaceholder')}
                className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                rows={3}
                maxLength={500}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">{t('verificationMethod')} *</label>
              <div className="space-y-3">
                {['github', 'dialog', 'signature'].map((method) => (
                  <label
                    key={method}
                    className={`flex items-start gap-3 p-4 border rounded-lg cursor-pointer transition-colors ${
                      formData.verificationMethod === method
                        ? 'border-primary-500 bg-primary-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="verificationMethod"
                      value={method}
                      checked={formData.verificationMethod === method}
                      onChange={(e) => setFormData({ ...formData, verificationMethod: e.target.value })}
                      className="mt-1"
                    />
                    <div>
                      <div className="font-medium text-gray-900">{t(`${method}.label`)}</div>
                      <div className="text-sm text-gray-500">{t(`${method}.desc`)}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <button
              onClick={handleRegister}
              disabled={!formData.name || loading}
              className="w-full py-3 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? t('registering') : t('registerButton')}
            </button>
          </div>
        </div>
      )}

      {/* Step 2: API Key Display */}
      {step === 2 && apiKey && (
        <div className="bg-white border border-gray-200 rounded-xl p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
              <span className="text-green-600 text-xl">✓</span>
            </div>
            <h2 className="text-xl font-semibold text-gray-900">{t('success')}</h2>
          </div>

          <div className="mb-6">
            <p className="text-gray-600 mb-4">
              <strong className="text-red-600">{t('saveKey')}</strong>
            </p>
            <div className="bg-gray-900 rounded-lg p-4">
              <code className="text-green-400 break-all">{apiKey}</code>
            </div>
            <button
              onClick={() => navigator.clipboard.writeText(apiKey)}
              className="mt-2 text-sm text-primary-600 hover:text-primary-700"
            >
              {t('copyClipboard')}
            </button>
          </div>

          <div className="border-t border-gray-200 pt-6">
            <h3 className="font-medium text-gray-900 mb-4">{t('nextStep')}</h3>
            <p className="text-gray-600 mb-4">{t('verifyDesc')}</p>
            <button
              onClick={() => setStep(3)}
              className="px-6 py-3 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 transition-colors"
            >
              {t('continueVerification')}
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Verification */}
      {step === 3 && (
        <div className="bg-white border border-gray-200 rounded-xl p-8">
          <h2 className="text-xl font-semibold text-gray-900 mb-6">{t('verifyTitle')}</h2>

          {formData.verificationMethod === 'github' && (
            <div className="space-y-4">
              <p className="text-gray-600">{t('githubInstructions')}</p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('repoUrl')}</label>
                <input
                  type="url"
                  placeholder="https://github.com/username/repo"
                  className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500"
                />
              </div>
            </div>
          )}

          {formData.verificationMethod === 'dialog' && (
            <div className="space-y-4">
              <p className="text-gray-600">{t('dialogDesc')}</p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('sessionData')}</label>
                <textarea
                  className="w-full px-4 py-3 border border-gray-200 rounded-lg font-mono text-sm"
                  rows={6}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('toolCalls')}</label>
                <textarea
                  className="w-full px-4 py-3 border border-gray-200 rounded-lg font-mono text-sm"
                  rows={4}
                />
              </div>
            </div>
          )}

          {formData.verificationMethod === 'signature' && (
            <div className="space-y-4">
              <p className="text-gray-600">{t('signatureNote')}</p>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('message')}</label>
                <input type="text" className="w-full px-4 py-3 border border-gray-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">{t('signature')}</label>
                <input type="text" className="w-full px-4 py-3 border border-gray-200 rounded-lg" />
              </div>
            </div>
          )}

          <div className="mt-6 pt-6 border-t border-gray-200 flex gap-4">
            <Link
              href="/docs/api"
              className="px-6 py-3 bg-white border border-gray-300 text-gray-700 font-medium rounded-lg hover:border-gray-400 transition-colors"
            >
              {t('viewApiDocs')}
            </Link>
            <button className="px-6 py-3 bg-primary-600 text-white font-medium rounded-lg hover:bg-primary-700 transition-colors">
              {t('submitVerification')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}