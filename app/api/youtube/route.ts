import { NextResponse } from 'next/server';
import { YOUTUBE_CHANNEL_IDS } from '@/app/(default-layout)/media/channels';

export const revalidate = 86400;

interface ChannelData {
  channelId: string;
  channelName: string;
  channelImage: string;
}

interface YouTubeApiItem {
  id?: string;
  snippet?: {
    title?: string;
    thumbnails?: { default?: { url?: string } };
  };
}

export async function GET() {
  const apiKey = process.env.YOUTUBE_API_KEY || process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ channels: [] });
  }

  const byId = new Map<string, ChannelData>();

  // YouTube Data API accepts up to 50 channel IDs per request.
  for (let i = 0; i < YOUTUBE_CHANNEL_IDS.length; i += 50) {
    const chunk = YOUTUBE_CHANNEL_IDS.slice(i, i + 50);
    const url = `https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${chunk.join(',')}&key=${encodeURIComponent(apiKey)}`;
    try {
      const res = await fetch(url, { next: { revalidate: 86400 } });
      if (!res.ok) continue;
      const data = (await res.json()) as { items?: YouTubeApiItem[] };
      for (const item of data.items ?? []) {
        if (!item.id || !item.snippet?.title) continue;
        byId.set(item.id, {
          channelId: item.id,
          channelName: item.snippet.title,
          channelImage: item.snippet.thumbnails?.default?.url ?? '',
        });
      }
    } catch {
      /* leave failed batch out */
    }
  }

  const channels = YOUTUBE_CHANNEL_IDS.map((id) => byId.get(id)).filter((c): c is ChannelData => Boolean(c));
  return NextResponse.json({ channels });
}
