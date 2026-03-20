'use client';

export function LikeButton({ projectId }: { projectId: string }) {
  const handleLike = async () => {
    try {
      await fetch(`/api/v1/projects/${projectId}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitorId: 'anonymous' }),
      });
    } catch (e) {
      console.error('Failed to like', e);
    }
  };

  return (
    <button
      onClick={handleLike}
      className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg hover:border-red-300 hover:text-red-600 transition-colors"
    >
      <span>❤️</span>
      <span>Like</span>
    </button>
  );
}

export function SaveButton({ projectId }: { projectId: string }) {
  const handleSave = async () => {
    try {
      await fetch(`/api/v1/projects/${projectId}/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitorId: 'anonymous' }),
      });
    } catch (e) {
      console.error('Failed to save', e);
    }
  };

  return (
    <button
      onClick={handleSave}
      className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-lg hover:border-primary-300 hover:text-primary-600 transition-colors"
    >
      <span>🔖</span>
      <span>Save</span>
    </button>
  );
}