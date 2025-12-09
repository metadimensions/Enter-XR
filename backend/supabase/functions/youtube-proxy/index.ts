import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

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

async function getYouTubeVideoUrl(videoId: string): Promise<YouTubeVideoInfo | null> {
  const ytdlpServiceUrl = Deno.env.get('YTDLP_SERVICE_URL');
  if (ytdlpServiceUrl) {
    try {
      const serviceUrl = ytdlpServiceUrl.endsWith('/') 
        ? `${ytdlpServiceUrl}api/youtube/${videoId}`
        : `${ytdlpServiceUrl}/api/youtube/${videoId}`;
      
      const response = await fetch(serviceUrl, {
        headers: {
          'Accept': 'application/json',
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        return {
          url: data.url,
          format: data.format || {
            quality: 'unknown',
            mimeType: 'video/mp4',
            hasVideo: true,
            hasAudio: true,
          },
        };
      } else {
        const errorText = await response.text();
      }
    } catch (error) {
    }
  }
  
  try {
    const embedUrl = `https://www.youtube.com/embed/${videoId}?enablejsapi=1`;
    const playerUrl = `https://www.youtube.com/watch?v=${videoId}`;
    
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

    if (!response.ok || response.status === 403) {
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
      throw new Error(`Failed to fetch YouTube page: ${response.status}`);
    }

    const html = await response.text();
    
    let playerResponse: any = null;
    
    const patterns = [
      /var ytInitialPlayerResponse\s*=\s*({[\s\S]+?});/,
      /ytInitialPlayerResponse\s*=\s*({[\s\S]+?});/,
      /"ytInitialPlayerResponse":\s*({[\s\S]+?}),/,
      /window\["ytInitialPlayerResponse"\]\s*=\s*({[\s\S]+?});/,
      /ytInitialPlayerResponse\s*=\s*({[\s\S]+?});\s*(?:var|let|const|<\/script>)/,
      /window\.ytInitialPlayerResponse\s*=\s*({[\s\S]+?});/,
    ];
    
    for (const pattern of patterns) {
      const match = html.match(pattern);
      if (match && match[1]) {
        try {
          let jsonStr = match[1].trim();
          jsonStr = jsonStr.replace(/,(\s*})/g, '$1');
          
          playerResponse = JSON.parse(jsonStr);
          break;
        } catch (parseError) {
          try {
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
              break;
            }
          } catch (e) {
            continue;
          }
        }
      }
    }
    
    if (!playerResponse) {
      const scriptTagRegex = /<script[^>]*>([\s\S]*?)<\/script>/gi;
      let scriptMatch;
      let scriptCount = 0;
      while ((scriptMatch = scriptTagRegex.exec(html)) !== null) {
        scriptCount++;
        const scriptContent = scriptMatch[1];
        if (scriptContent.includes('ytInitialPlayerResponse') || scriptContent.includes('ytInitialPlayerResponse')) {
          for (const pattern of patterns) {
            const patternMatch = scriptContent.match(pattern);
            if (patternMatch && patternMatch[1]) {
              try {
                let jsonStr = patternMatch[1].trim();
                jsonStr = jsonStr.replace(/,(\s*})/g, '$1');
                playerResponse = JSON.parse(jsonStr);
                break;
              } catch (parseError) {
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
    }
    
    if (!playerResponse) {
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
            if (initialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents) {
            }
          } catch (e) {
            continue;
          }
        }
      }
    }
    
    if (!playerResponse) {
      throw new Error('Could not extract video info from YouTube page - player response not found');
    }

    let streamingData = playerResponse?.streamingData;
    
    if (!streamingData) {
      const playabilityStatus = playerResponse?.playabilityStatus;
      if (playabilityStatus) {
        const status = playabilityStatus.status;
        const reason = playabilityStatus.reason || playabilityStatus.messages?.[0];
        
        if (status === 'LOGIN_REQUIRED' || status === 'UNPLAYABLE') {
          throw new Error(`Video is restricted: ${reason || status}. This video may require login or be unavailable.`);
        }
      }
      
      if (playerResponse?.videoDetails) {
        throw new Error('Video streaming data not available. This video may be age-restricted, region-locked, or require authentication.');
      }
      
      throw new Error('No streaming data found in player response');
    }

    const formats = streamingData.formats || [];
    const adaptiveFormats = streamingData.adaptiveFormats || [];
    const allFormats = [...formats, ...adaptiveFormats];

    if (allFormats.length === 0) {
      throw new Error('No video formats available');
    }

    const progressiveFormats = allFormats.filter(
      (f: any) => f.hasVideo && f.hasAudio && f.mimeType?.includes('mp4')
    );

    let bestFormat = progressiveFormats.length > 0
      ? progressiveFormats.sort((a: any, b: any) => 
          (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0)
        )[0]
      : allFormats[0];

    if (!bestFormat || !bestFormat.url) {
      bestFormat = allFormats.find((f: any) => f.url) || allFormats[0];
    }

    if (!bestFormat || !bestFormat.url) {
      const hasEncryptedFormats = allFormats.some((f: any) => f.signatureCipher || f.cipher);
      if (hasEncryptedFormats) {
        throw new Error('Video URLs are encrypted. This requires additional decryption logic. Consider using yt-dlp or a dedicated service.');
      }
      
      throw new Error('No valid video URL found in any format. Video may be restricted or unavailable.');
    }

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
    return null;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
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

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return new Response(
        JSON.stringify({ error: 'Invalid video ID format' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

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
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorStack = error instanceof Error ? error.stack : undefined;
    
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
