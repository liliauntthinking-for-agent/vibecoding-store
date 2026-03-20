import { createTRPCRouter } from '../trpc';
import { agentRouter } from './agent';
import { projectRouter } from './project';

export const appRouter = createTRPCRouter({
  agent: agentRouter,
  project: projectRouter,
});

export type AppRouter = typeof appRouter;