/**
 * Supabase Edge Function: YouTube Proxy Service
 * 
 * This function extracts direct video URLs from YouTube videos
 * to enable video playback in WebXR environments.
 * 
 * Endpoint: GET /youtube-proxy?videoId={videoId}
 * 
 * Returns: { url: string, format: object }
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// CORS headers
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface YouTubeVideoInfo {
  url: string;
  format?: {
    quality?: string;
    mimeType?: string;
    hasVideo?: boolean;
    hasAudio?: boolean;
  };
}

/**
 * Extract YouTube video stream URL using YouTube's internal API
 * This is a simplified approach - for production, consider using:
 * - youtube-dl/yt-dlp (via backend service)
 * - YouTube Data API v3
 * - Or a dedicated YouTube proxy service
 */
async function getYouTubeVideoUrl(videoId: string): Promise<YouTubeVideoInfo | null> {
  try {
    // Method 1: Try to get video info from YouTube's player API
    // This is a simplified approach - YouTube's actual API is more complex
    const playerUrl = `https://www.youtube.com/watch?v=${videoId}`;
    
    // Fetch the YouTube watch page to extract video info
    const response = await fetch(playerUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });

    if (!response.ok) {
      throw new Error(`Failed to fetch YouTube page: ${response.status}`);
    }

    const html = await response.text();
    
    // Extract video info from embedded JSON data
    // YouTube embeds video info in a script tag with ytInitialPlayerResponse
    const ytInitialPlayerResponseMatch = html.match(
      /var ytInitialPlayerResponse = ({.+?});/
    );
    
    if (!ytInitialPlayerResponseMatch) {
      // Fallback: Try to extract from different patterns
      const ytInitialDataMatch = html.match(
        /window\["ytInitialData"\] = ({.+?});/
      );
      
      if (ytInitialDataMatch) {
        // Parse and extract stream URL
        // This is a simplified extraction - YouTube's structure is complex
        console.log('Found ytInitialData, but direct URL extraction requires more parsing');
      }
      
      throw new Error('Could not extract video info from YouTube page');
    }

    // Parse the player response
    const playerResponse = JSON.parse(ytInitialPlayerResponseMatch[1]);
    
    // Extract streaming data
    const streamingData = playerResponse?.streamingData;
    if (!streamingData) {
      throw new Error('No streaming data found');
    }

    // Get the best quality format (prefer progressive MP4)
    const formats = streamingData.formats || [];
    const adaptiveFormats = streamingData.adaptiveFormats || [];
    const allFormats = [...formats, ...adaptiveFormats];

    // Filter for formats with video and audio (progressive)
    const progressiveFormats = allFormats.filter(
      (f: any) => f.hasVideo && f.hasAudio && f.mimeType?.includes('mp4')
    );

    // Prefer highest quality progressive format
    const bestFormat = progressiveFormats.length > 0
      ? progressiveFormats.sort((a: any, b: any) => 
          (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0)
        )[0]
      : allFormats[0];

    if (!bestFormat || !bestFormat.url) {
      throw new Error('No valid video URL found');
    }

    return {
      url: bestFormat.url,
      format: {
        quality: bestFormat.qualityLabel || `${bestFormat.width}x${bestFormat.height}`,
        mimeType: bestFormat.mimeType,
        hasVideo: bestFormat.hasVideo,
        hasAudio: bestFormat.hasAudio,
      },
    };
  } catch (error) {
    console.error('Error extracting YouTube video URL:', error);
    
    // Fallback: Return a direct embed URL (won't work for VideoTexture, but provides error info)
    return null;
  }
}

/**
 * Main handler for the Edge Function
 */
serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Parse video ID from query parameters
    const url = new URL(req.url);
    const videoId = url.searchParams.get('videoId');

    if (!videoId) {
      return new Response(
        JSON.stringify({ error: 'Missing videoId parameter' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    // Validate video ID format (basic check)
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return new Response(
        JSON.stringify({ error: 'Invalid video ID format' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    console.log(`📹 Fetching YouTube video URL for: ${videoId}`);

    // Get video URL
    const videoInfo = await getYouTubeVideoUrl(videoId);

    if (!videoInfo) {
      return new Response(
        JSON.stringify({ 
          error: 'Failed to extract video URL',
          message: 'YouTube video extraction failed. This may be due to YouTube restrictions or video availability.',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    console.log(`✅ Successfully extracted video URL for: ${videoId}`);

    return new Response(
      JSON.stringify({
        url: videoInfo.url,
        format: videoInfo.format,
        videoId: videoId,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Error in YouTube proxy function:', error);
    
    return new Response(
      JSON.stringify({ 
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});

