// Container liveness only: authentication and Convex availability are checked separately.
export function GET() {
  return new Response("ok", { headers: { "Cache-Control": "no-store" } });
}
