import { connection } from "next/server";

// Public health check: 200 with the app version and the deployed commit.
// Checked after every deploy (docs/DEPLOY.md). No database call, so it stays
// cheap and cannot be used to load the database.
export async function GET() {
  await connection(); // run per request, so a 200 proves the server function is alive
  return Response.json(
    {
      ok: true,
      version: process.env.APP_VERSION ?? "unknown",
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
