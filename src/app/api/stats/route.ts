import { NextRequest } from "next/server";
import { Redis } from "@upstash/redis";

function getRedis(): Redis | null {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

export async function GET() {
  const redis = getRedis();
  if (!redis) {
    return Response.json({ pageViews: 0, reportsGenerated: 0 });
  }
  const [pageViews, reportsGenerated] = await Promise.all([
    redis.get<number>("fallrx:pageViews"),
    redis.get<number>("fallrx:reports"),
  ]);
  return Response.json({
    pageViews: pageViews ?? 0,
    reportsGenerated: reportsGenerated ?? 0,
  });
}

export async function POST(req: NextRequest) {
  const redis = getRedis();
  if (!redis) {
    return Response.json({ ok: false, reason: "KV not configured" });
  }
  const { type } = await req.json();
  if (type === "pageView") {
    await redis.incr("fallrx:pageViews");
  } else if (type === "report") {
    await redis.incr("fallrx:reports");
  }
  return Response.json({ ok: true });
}
