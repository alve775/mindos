# Neon Journal trial

Use this guide only for the Phase 2 account journal. Demo and personal use work with no environment file. The local dashboard keeps its original URLs. Each tab chooses demo or personal storage independently. Account pages use `/app/journal` and never import either local snapshot. Switching back to the local app keeps the account session active until you log out.

## 1. Prepare an isolated database

Use a new empty **Free** project in the [Neon Console](https://console.neon.tech), preferably AWS Singapore. Use the same branch and database for Auth, the migration and the application. Keep the trial synthetic. Leave any existing Supabase project alone.

## 2. Enable Neon Auth

Enable managed Neon Auth with email and password. Allow localhost for local testing, use verification codes for the shared email provider and enable **Revoke sessions on password reset**. Use only trusted app origins. Copy the Auth URL including its path to your local configuration in step 4. See [Neon's Next.js guide](https://neon.com/docs/auth/quick-start/nextjs-api-only) and [password reset settings](https://neon.com/docs/auth/guides/password-reset).

## 3. Apply the migration once

Run [001_journal.sql](../migrations/neon/001_journal.sql) as the branch owner in the SQL editor. It checks for the managed Auth table, creates the restricted `mindos_app` role, and installs the Journal table and its policies. Do not run the old root schema or Supabase migrations.

For a newly created passwordless SQL role, follow [Neon's first-password instructions](https://neon.com/docs/manage/roles#set-a-first-password-on-a-role-created-with-sql). Use a random temporary value from a trusted client and immediately rotate it through Neon. Keep the final generated password out of SQL history, the source tree and chat. Choose **mindos_app** in Connect and copy the TLS-enabled connection string. Never use owner credentials in the app.

## 4. Configure the server

Copy [the template](../.env.example) to `.env.local` in this worktree. Keep the file private. Set `APP_URL` to the actual app origin (by default `http://localhost:3000`), `NEON_AUTH_BASE_URL` to the Auth URL, `NEON_AUTH_COOKIE_SECRET` to a new random secret of at least 32 characters and `DATABASE_URL` to the restricted role's connection string. Restart the app after changes. These variables stay server-side.

## 5. Verify with two synthetic accounts

1. In two independent browser profiles, register A and B using separate test mailboxes you control. Verify each email and log in. Confirm each starts empty, even with demo and personal browser entries already present.
2. Create, reload, edit and delete an entry in each account. Verify that A's entries never appear for B. Check desktop and mobile. Revisit after logout, try Back and test an old open editor after switching accounts.
3. Use the actual email reset link. Check that the old password, old sessions and reused link fail. Repeat after session expiry and revocation. Check the private Journal fails closed during an outage and local saves continue working.
4. For the database checks, add the two synthetic Auth user UUIDs to the ignored local file as `NEON_TEST_USER_A` and `NEON_TEST_USER_B`. With Node 22.12+ and dependencies installed, run the following from the checkout.

```sh
node --env-file=.env.local scripts/neon-isolation.mjs
```

The opt-in script writes synthetic entries, checks access in both directions, tests connection reuse and concurrent transactions, then cleans up its own fixtures. Confirm the final report shows all checks passing and cleanup succeeded. The test UUIDs are only for this script. Remove them after the run.

PostgreSQL trusts the server to set the verified user ID inside each transaction. The runtime password would let its holder set that value, so never distribute the URL to clients. The app also filters by the verified ID and rejects edits from a different account's open page. The role cannot update ownership.

The checks above are required before accepting the hosted trial. Local emulation cannot validate Neon email delivery, branch configuration or hosted pooling. Other account features are outside this trial.
