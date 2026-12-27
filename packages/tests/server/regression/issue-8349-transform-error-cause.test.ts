import { testServerAndClientResource } from '@trpc/client/__tests__/testClientResource';
import { httpBatchLink, httpLink } from '@trpc/client';
import { initTRPC } from '@trpc/server';
import SuperJSON from 'superjson';

class Money {
  constructor(public cents: number) {}
}
const serverJSON = new SuperJSON();
serverJSON.registerClass(Money, 'Money');
const clientJSON = new SuperJSON(); // the client forgot to register Money

const t = initTRPC.create({ transformer: serverJSON });
const router = t.router({ price: t.procedure.query(() => new Money(1999)) });

test.each([httpLink, httpBatchLink])(
  '%o: transformer error is in the cause chain',
  async (link) => {
    await using ctx = testServerAndClientResource(router, {
      client: (o) => ({
        links: [link({ url: o.httpUrl, transformer: clientJSON })],
      }),
    });
    const err = await ctx.client.price.query().catch((e) => e);

    let direct: unknown;
    try {
      clientJSON.deserialize(serverJSON.serialize(new Money(1999)));
    } catch (e) {
      direct = e;
    }

    const chain: string[] = [];
    for (let e = err; e; e = e.cause) chain.push(String(e.message));
    expect(chain.join(' <- ')).toContain((direct as Error).message);
  },
);
