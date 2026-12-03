import * as Cloudflare from "@alchemy.run/cloudflare";
import * as GitHub from "@alchemy.run/github";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

const CLOUDFLARE_ACCOUNT_ID = "7512ee540130ed1366a5034ae53d3c58";
const GITHUB_OWNER = "osbyrne";
const GITHUB_REPOSITORY = "pixelpipes";

export default Alchemy.Stack(
  "pixelpipes-github",
  {
    providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
    state: Cloudflare.state({
      accountId: CLOUDFLARE_ACCOUNT_ID,
    }),
  },
  Effect.gen(function* () {
    const ciToken = yield* Cloudflare.ApiToken.AccountApiToken("CIToken", {
      name: "pixelpipes-github-actions",
      accountId: CLOUDFLARE_ACCOUNT_ID,
      policies: [
        {
          effect: "allow",
          permissionGroups: [
            "Workers Scripts Write",
            "Account Settings Write",
            "Secrets Store Write",
            "Workers Tail Read",
          ],
          resources: {
            [`com.cloudflare.api.account.${CLOUDFLARE_ACCOUNT_ID}`]: "*",
          },
        },
      ],
    });

    yield* GitHub.Secret("CloudflareApiToken", {
      owner: GITHUB_OWNER,
      repository: GITHUB_REPOSITORY,
      name: "CLOUDFLARE_API_TOKEN",
      value: ciToken.value,
    });

    yield* GitHub.Variable("CloudflareAccountId", {
      owner: GITHUB_OWNER,
      repository: GITHUB_REPOSITORY,
      name: "CLOUDFLARE_ACCOUNT_ID",
      value: CLOUDFLARE_ACCOUNT_ID,
    });

    return {
      tokenId: ciToken.tokenId,
    };
  }),
);
