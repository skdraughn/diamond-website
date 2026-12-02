# MLB Krillion

Diamond's website port starts from Gridiron commit `8561883f`. Diamond commit `7531c46` preserves all 375 copied game, Orbit API, control and art blobs with identical Git hashes. Gridiron's later `7a59e115` has the same engine, API and flight assets. Its changes in the game directory concern the guide's referral. Diamond publishes first-flight results and practice without a standings service. The percentile chart models 512 flights through the published answer pools.

## Local play and tests

Run `npm ci` and use the same ignored `src/aws-exports.js` as the site's Amplify build. `npm run dev` exposes `/mlb-krillion` on a local development server. The preview includes December 2 and 3, 2026 Eastern. Dates without a board show the unavailable state. The board generator and publisher each take an explicit date.

Run `npm test` for the website and MLB data/state checks. For the full browser replay, build with `NEXT_PUBLIC_MLB_KRILLION_ENABLED=1` and run `node scripts/mlb-krillion/replay.mjs`. It starts and stops its own loopback production server with a fixed date. It uses Playwright Chromium and WebKit. Set `KRILLION_REPLAY_OUTPUT` to save screenshots. The optional account integration test accepts a disposable loopback DynamoDB endpoint via `AWS_ENDPOINT_URL_DYNAMODB` and local dummy credentials. Run `node scripts/mlb-krillion/account-test.mjs` against that endpoint.

## Board preparation

`python scripts/mlb-krillion/build_boards.py YYYY-MM-DD SEASON` reads Diamond's pinned player snapshot and MLB's regular-season hitting and pitching totals. It uses MLB award recipient IDs for All-Star, league MVP and Cy Young recognition, combines those with career length and season production, and freezes each player's grade. A season clue uses full MLB season totals. Review all seven pools and evidence before publication. The generator stops on an unresolved ID or attempted replacement of an existing date.

`node scripts/mlb-krillion/publish.mjs YYYY-MM-DD` checks the two hashes, answer identities and scoring contract locally. In an authorized publication, `--publish` uploads the private roster and board to the configured S3 bucket, reads both back, then writes and verifies the immutable Eastern date pointer. Existing identical files are reusable. Existing conflicting pointers fail. Published dates need no website rebuild.

## Production connections

The CloudFormation template `infrastructure/mlb-krillion.yml` defines a retained private versioned bucket, attempts/receipts/history table, signing secret and separate browser client in Diamond's existing Cognito pool. Its policy grants the specified Amplify compute role access to these game resources and the existing Diamond user's points field. The website account uses the same Cognito subject and verifies the existing profile through owner-authorized AppSync. The December 2 inspection found Diamond's existing client supported username/password, Apple and Google but its OAuth callback was mobile-only. The new client supplies the web callback.

For a separately authorized release, supply the existing Diamond pool, User table and Amplify compute role to the stack. Set the nonsecret branch values `MLB_KRILLION_ATTEMPTS_TABLE`, `MLB_KRILLION_USERS_TABLE`, `MLB_KRILLION_BOARD_BUCKET`, `MLB_KRILLION_SECRET_ARN`, `NEXT_PUBLIC_DIAMOND_WEB_CLIENT_ID` and `NEXT_PUBLIC_DIAMOND_AUTH_DOMAIN` (the inspected pool domain is `diamondtrivia.auth.us-east-1.amazoncognito.com`). Authorized build and route activation use `NEXT_PUBLIC_MLB_KRILLION_ENABLED=1`. The release is off by default in production builds. The build carries resource identifiers and fetches the signing key server-side from Secrets Manager.

Verify two consecutive Eastern publications and one authorized account from sign-in through settlement. Confirm its career points increased once, its coins stayed unchanged, its results survive reload on another device, and practice awards zero. Check the web OAuth return on the actual production domain. Disable the feature and rebuild, or restore the preceding green build, to withdraw it. Keep saved flights, receipts and the private board versions.
