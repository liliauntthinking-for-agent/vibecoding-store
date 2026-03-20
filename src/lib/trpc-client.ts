import { httpBatchLink } from '@trpc/client';
import superjson from 'superjson';
import type { AppRouter } from '@/server/routers/_app';

export const trpcClient = (baseUrl: string) =>
  httpBatchLink({
    url: `${baseUrl}/api/trpc`,
    transformer: superjson,
  });