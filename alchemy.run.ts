import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";

const CLOUDFLARE_ACCOUNT_ID = "7512ee540130ed1366a5034ae53d3c58";

export default Alchemy.Stack(
  "pixelpipes",
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state({
      accountId: CLOUDFLARE_ACCOUNT_ID,
    }),
  },
  Effect.gen(function* () {
    const stage = yield* Alchemy.Stage;

    const website = yield* Cloudflare.Website.Vite("Website", {
      name: stage === "prod" ? "pixelpipes" : undefined,
      compatibility: {
        date: "2026-12-03",
      },
      observability: {
        enabled: true,
        logs: {
          enabled: true,
          invocationLogs: true,
        },
        traces: {
          enabled: true,
        },
      },
      assets: {
        notFoundHandling: "single-page-application",
      },
      memo: {
        include: [
          "src/**",
          "public/**",
          "index.html",
          "package.json",
          "vite.config.ts",
        ],
        lockfile: true,
      },
    });

    return {
      url: website.url,
    };
  }),
);
