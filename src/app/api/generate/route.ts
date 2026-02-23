import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, buildUserPrompt } from "@/lib/prompts";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { video, ...patient } = body;

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "ANTHROPIC_API_KEY is not configured" },
        { status: 500 }
      );
    }

    const client = new Anthropic({ apiKey });

    // Build user message content — text-only or multimodal with video frames
    let userContent: Anthropic.MessageCreateParams["messages"][0]["content"];

    if (video?.frames?.length > 0) {
      const contentBlocks: Anthropic.MessageCreateParams["messages"][0]["content"] &
        object[] = [];

      // Add image frames for gait analysis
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

      // Add text prompt with video context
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

    const message = await client.messages.create({
      model: "claude-sonnet-4-5-20250929",
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userContent }],
    });

    const textBlock = message.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json(
        { error: "No text response from AI" },
        { status: 500 }
      );
    }

    const raw = textBlock.text.trim();
    // Strip markdown code fences if present
    const jsonStr = raw.replace(/^```json?\s*/, "").replace(/\s*```$/, "");
    const prescription = JSON.parse(jsonStr);
    prescription.generatedAt = new Date().toISOString();

    return NextResponse.json(prescription);
  } catch (err: unknown) {
    console.error("API Error:", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
