import { NextRequest } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, buildUserPrompt } from "@/lib/prompts";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { video, ...patient } = body;

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: "ANTHROPIC_API_KEY is not configured" }),
        { status: 500, headers: { "Content-Type": "text/plain" } }
      );
    }

    const client = new Anthropic({ apiKey });

    let userContent: Anthropic.MessageCreateParams["messages"][0]["content"];

    if (video?.frames?.length > 0) {
      const contentBlocks: Anthropic.MessageCreateParams["messages"][0]["content"] &
        object[] = [];

      for (const frame of video.frames as string[]) {
        contentBlocks.push({
          type: "image" as const,
          source: {
            type: "base64" as const,
            media_type: "image/jpeg" as const,
            data: frame,
          },
        });
      }

      contentBlocks.push({
        type: "text" as const,
        text: buildUserPrompt(patient, {
          viewAngles: video.viewAngles,
          walkingPattern: video.walkingPattern,
          frameCount: video.frames.length,
        }),
      });

      userContent = contentBlocks;
    } else {
      userContent = buildUserPrompt(patient);
    }

    // Stream token-by-token to keep connection alive and avoid Vercel timeout
    const stream = client.messages.stream({
      model: "claude-sonnet-4-5-20250929",
      max_tokens: 16384,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userContent }],
    });

    const encoder = new TextEncoder();

    const readable = new ReadableStream({
      async start(controller) {
        try {
          // Send immediate whitespace to establish connection and prevent edge timeout
          controller.enqueue(encoder.encode(" "));
          for await (const event of stream) {
            if (
              event.type === "content_block_delta" &&
              event.delta.type === "text_delta"
            ) {
              controller.enqueue(encoder.encode(event.delta.text));
            }
          }
          controller.close();
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Unknown error";
          controller.enqueue(
            encoder.encode(`\n\n__ERROR__:${msg}`)
          );
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  } catch (err: unknown) {
    console.error("API Error:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "text/plain" },
    });
  }
}
