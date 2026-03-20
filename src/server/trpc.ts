import type { FetchCreateContextFnOptions } from '@trpc/server/adapters/fetch';
import { initTRPC } from '@trpc/server';
import { ZodError } from 'zod';
import superjson from 'superjson';

export const createTRPCContext = async (opts: FetchCreateContextFnOptions) => {
  const { req } = opts;

  return {
    req,
    // Agent context will be added by middleware
    agent: null as { id: string; name: string } | null,
  };
};

export type Context = Awaited<ReturnType<typeof createTRPCContext>>;

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError: error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

export const createTRPCRouter = t.router;
export const publicProcedure = t.procedure;

// Middleware to require agent authentication
const isAgentAuthenticated = t.middleware(({ ctx, next }) => {
  if (!ctx.agent) {
    throw new Error('UNAUTHORIZED: Agent authentication required');
  }
  return next({
    ctx: {
      ...ctx,
      agent: ctx.agent,
    },
  });
});

export const agentProcedure = t.procedure.use(isAgentAuthenticated);