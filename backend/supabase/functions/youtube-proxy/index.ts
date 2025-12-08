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

// CORS headers
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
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
    // Try using YouTube's embed endpoint first (less likely to trigger bot detection)
    // If that fails, fall back to the watch page
    const embedUrl = `https://www.youtube.com/embed/${videoId}?enablejsapi=1`;
    const playerUrl = `https://www.youtube.com/watch?v=${videoId}`;
    
    console.log(`Fetching YouTube embed page for video: ${videoId}`);
    
    // Try embed endpoint first (less bot detection)
    let response = await fetch(embedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Referer': 'https://www.youtube.com/',
        'Origin': 'https://www.youtube.com',
      },
    });

    // If embed fails or doesn't have the data, try watch page
    if (!response.ok || response.status === 403) {
      console.log('Embed endpoint failed, trying watch page...');
      response = await fetch(playerUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Referer': 'https://www.youtube.com/',
          'Origin': 'https://www.youtube.com',
          'Sec-Fetch-Dest': 'document',
          'Sec-Fetch-Mode': 'navigate',
          'Sec-Fetch-Site': 'same-origin',
          'Sec-Fetch-User': '?1',
          'Upgrade-Insecure-Requests': '1',
        },
      });
    }

    if (!response.ok) {
      console.error(`Failed to fetch YouTube page: ${response.status} ${response.statusText}`);
      throw new Error(`Failed to fetch YouTube page: ${response.status}`);
    }

    const html = await response.text();
    console.log(`Fetched HTML, length: ${html.length}`);
    
    // Try multiple extraction patterns
    let playerResponse: any = null;
    
    // Log a sample of the HTML to help debug (first 2000 chars)
    console.log('HTML sample (first 2000 chars):', html.substring(0, 2000));
    
    // Pattern 1: ytInitialPlayerResponse (most common)
    // Using [\s\S] instead of . with s flag for better compatibility
    const patterns = [
      // Standard patterns
      /var ytInitialPlayerResponse\s*=\s*({[\s\S]+?});/,
      /ytInitialPlayerResponse\s*=\s*({[\s\S]+?});/,
      /"ytInitialPlayerResponse":\s*({[\s\S]+?}),/,
      /window\["ytInitialPlayerResponse"\]\s*=\s*({[\s\S]+?});/,
      // Try with escaped quotes
      /ytInitialPlayerResponse\s*=\s*({[\s\S]+?});\s*(?:var|let|const|<\/script>)/,
      // Try finding in window.ytInitialPlayerResponse
      /window\.ytInitialPlayerResponse\s*=\s*({[\s\S]+?});/,
    ];
    
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match && match[1]) {
        try {
          // Clean up the JSON string - remove trailing commas and fix common issues
          let jsonStr = match[1].trim();
          // Remove trailing comma before closing brace if present
          jsonStr = jsonStr.replace(/,(\s*})/g, '$1');
          
          // Try to parse the JSON
          playerResponse = JSON.parse(jsonStr);
          console.log('✅ Found ytInitialPlayerResponse using pattern');
          break;
        } catch (parseError) {
          console.warn('Failed to parse JSON from pattern match:', parseError);
          // Try to find where the JSON actually ends
          try {
            // Find the matching closing brace
            let braceCount = 0;
            let jsonEnd = 0;
            for (let i = 0; i < match[1].length; i++) {
              if (match[1][i] === '{') braceCount++;
              if (match[1][i] === '}') braceCount--;
              if (braceCount === 0) {
                jsonEnd = i + 1;
                break;
              }
            }
            if (jsonEnd > 0) {
              const cleanedJson = match[1].substring(0, jsonEnd);
              playerResponse = JSON.parse(cleanedJson);
              console.log('✅ Found ytInitialPlayerResponse using cleaned JSON');
              break;
            }
          } catch (e) {
            continue;
          }
        }
      }
    }
    
    // If no player response found, try to find it in script tags
    if (!playerResponse) {
      console.log('Trying to find in script tags...');
      const scriptTagRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
      let scriptMatch;
      let scriptCount = 0;
      while ((scriptMatch = scriptTagRegex.exec(html)) !== null) {
        scriptCount++;
        const scriptContent = scriptMatch[1];
        if (scriptContent.includes('ytInitialPlayerResponse') || scriptContent.includes('ytInitialPlayerResponse')) {
          console.log(`Found potential match in script tag ${scriptCount}`);
          for (const pattern of patterns) {
            const patternMatch = scriptContent.match(pattern);
            if (patternMatch && patternMatch[1]) {
              try {
                let jsonStr = patternMatch[1].trim();
                jsonStr = jsonStr.replace(/,(\s*})/g, '$1');
                playerResponse = JSON.parse(jsonStr);
                console.log('✅ Found ytInitialPlayerResponse in script tag');
                break;
              } catch (parseError) {
                // Try finding matching braces
                try {
                  let braceCount = 0;
                  let jsonEnd = 0;
                  for (let i = 0; i < patternMatch[1].length; i++) {
                    if (patternMatch[1][i] === '{') braceCount++;
                    if (patternMatch[1][i] === '}') braceCount--;
                    if (braceCount === 0) {
                      jsonEnd = i + 1;
                      break;
                    }
                  }
                  if (jsonEnd > 0) {
                    const cleanedJson = patternMatch[1].substring(0, jsonEnd);
                    playerResponse = JSON.parse(cleanedJson);
                    console.log('✅ Found ytInitialPlayerResponse in script tag (cleaned)');
                    break;
                  }
                } catch (e) {
                  continue;
                }
              }
            }
          }
          if (playerResponse) break;
        }
      }
      console.log(`Searched ${scriptCount} script tags`);
    }
    
    // Try alternative: Look for ytInitialData which sometimes contains player info
    if (!playerResponse) {
      console.log('Trying ytInitialData as fallback...');
      const ytInitialDataPatterns = [
        /var ytInitialData\s*=\s*({[\s\S]+?});/,
        /window\["ytInitialData"\]\s*=\s*({[\s\S]+?});/,
        /"ytInitialData":\s*({[\s\S]+?}),/,
      ];
      
      for (const pattern of ytInitialDataPatterns) {
        const match = html.match(pattern);
        if (match && match[1]) {
          try {
            let jsonStr = match[1].trim();
            jsonStr = jsonStr.replace(/,(\s*})/g, '$1');
            const initialData = JSON.parse(jsonStr);
            // Try to find player response in initialData
            if (initialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents) {
              // This is a different structure, might not have streaming data directly
              console.log('Found ytInitialData but it has different structure');
            }
          } catch (e) {
            continue;
          }
        }
      }
    }
    
    if (!playerResponse) {
      console.error('Could not find ytInitialPlayerResponse in HTML');
      throw new Error('Could not extract video info from YouTube page - player response not found');
    }

    // Log available keys for debugging
    console.log('Player response keys:', Object.keys(playerResponse || {}));
    
    // Extract streaming data
    let streamingData = playerResponse?.streamingData;
    
    // If no streamingData, check for playability status and error reasons
    if (!streamingData) {
      const playabilityStatus = playerResponse?.playabilityStatus;
      if (playabilityStatus) {
        const status = playabilityStatus.status;
        const reason = playabilityStatus.reason || playabilityStatus.messages?.[0];
        
        console.error('Video playability status:', status);
        console.error('Reason:', reason);
        
        // Check for common restriction reasons
        if (status === 'LOGIN_REQUIRED' || status === 'UNPLAYABLE') {
          throw new Error(`Video is restricted: ${reason || status}. This video may require login or be unavailable.`);
        }
      }
      
      // Try alternative: check if videoDetails exists (means we got the response but no streaming data)
      if (playerResponse?.videoDetails) {
        console.log('Video details found but no streaming data - video may be restricted');
        throw new Error('Video streaming data not available. This video may be age-restricted, region-locked, or require authentication.');
      }
      
      console.error('No streamingData in player response');
      console.error('Player response structure:', JSON.stringify(playerResponse, null, 2).substring(0, 1000));
      throw new Error('No streaming data found in player response');
    }

    // Get the best quality format (prefer progressive MP4)
    const formats = streamingData.formats || [];
    const adaptiveFormats = streamingData.adaptiveFormats || [];
    const allFormats = [...formats, ...adaptiveFormats];

    console.log(`Found ${formats.length} formats and ${adaptiveFormats.length} adaptive formats`);

    if (allFormats.length === 0) {
      throw new Error('No video formats available');
    }

    // Filter for formats with video and audio (progressive)
    const progressiveFormats = allFormats.filter(
      (f: any) => f.hasVideo && f.hasAudio && f.mimeType?.includes('mp4')
    );

    // Prefer highest quality progressive format
    let bestFormat = progressiveFormats.length > 0
      ? progressiveFormats.sort((a: any, b: any) => 
          (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0)
        )[0]
      : allFormats[0];

    // If no progressive format, try to find any format with a URL
    if (!bestFormat || !bestFormat.url) {
      bestFormat = allFormats.find((f: any) => f.url) || allFormats[0];
    }

    if (!bestFormat || !bestFormat.url) {
      console.error('No format with URL found');
      console.error('Total formats available:', allFormats.length);
      console.error('Format sample (first 3):', allFormats.slice(0, 3).map((f: any) => ({
        hasVideo: f.hasVideo,
        hasAudio: f.hasAudio,
        mimeType: f.mimeType,
        hasUrl: !!f.url,
        quality: f.qualityLabel || f.quality,
      })));
      
      // Check if formats have signatureCipher (encrypted URLs that need decoding)
      const hasEncryptedFormats = allFormats.some((f: any) => f.signatureCipher || f.cipher);
      if (hasEncryptedFormats) {
        throw new Error('Video URLs are encrypted. This requires additional decryption logic. Consider using yt-dlp or a dedicated service.');
      }
      
      throw new Error('No valid video URL found in any format. Video may be restricted or unavailable.');
    }

    console.log(`✅ Selected format: ${bestFormat.qualityLabel || bestFormat.quality || 'unknown'}`);

    return {
      url: bestFormat.url,
      format: {
        quality: bestFormat.qualityLabel || bestFormat.quality || `${bestFormat.width}x${bestFormat.height}`,
        mimeType: bestFormat.mimeType,
        hasVideo: bestFormat.hasVideo,
        hasAudio: bestFormat.hasAudio,
      },
    };
  } catch (error) {
    console.error('Error extracting YouTube video URL:', error);
    console.error('Error details:', error instanceof Error ? error.message : String(error));
    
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
    
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : undefined;
    
    console.error('Error details:', errorMessage);
    if (errorStack) {
      console.error('Error stack:', errorStack);
    }
    
    return new Response(
      JSON.stringify({ 
        error: 'Internal server error',
        message: errorMessage,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});

