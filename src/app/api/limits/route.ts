import { getAllFeatureAvailability } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Returns live project-wide quota availability for chat, voice input (STT), and audio playback (TTS)
 * without consuming any model quota.
 */
export async function GET() {
  const features = getAllFeatureAvailability();

  return Response.json(
    {
      features,
      checkedAt: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
