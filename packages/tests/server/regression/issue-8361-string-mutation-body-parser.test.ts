// @vitest-environment node
import type http from 'http';
import { createTRPCClient, httpLink } from '@trpc/client';
import { initTRPC } from '@trpc/server';
import * as trpcExpress from '@trpc/server/adapters/express';
import { makeAsyncResource } from '@trpc/server/unstable-core-do-not-import';
import express from 'express';

const t = initTRPC.create();
const router = t.router({
  echo: t.procedure.input((v) => v).mutation((opts) => opts.input),
});

async function startServer() {
  const app = express();
  // Like Next.js' `parseBody`: JSON.parse the body before the route runs and
  // assign the parsed value to `req.body`, even when it is a plain string.
  app.use((req, _res, next) => {
    if (req.headers['content-type']?.startsWith('application/json')) {
      let raw = '';
      req.on('data', (chunk) => (raw += chunk));
      req.on('end', () => {
        (req as { body?: unknown }).body = raw ? JSON.parse(raw) : undefined;
        next();
      });
      return;
    }
    next();
  });
  app.use('/', trpcExpress.createExpressMiddleware({ router }));

  const server = await new Promise<http.Server>((resolve) => {
    const server = app.listen(0, () => resolve(server));
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('expected the server to listen on a TCP address');
  }
  const url = `http://localhost:${address.port}`;

  return makeAsyncResource(
    {
      client: createTRPCClient<typeof router>({
        links: [httpLink({ url })],
      }),
    },
    () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => {
          err ? reject(err) : resolve();
        }),
      ),
  );
}

test.each(['hello', '123', ''])(
  'a string mutation input %j reaches the procedure through a JSON body parser',
  async (input) => {
    await using $ = await startServer();
    expect(await $.client.echo.mutate(input)).toBe(input);
  },
);
