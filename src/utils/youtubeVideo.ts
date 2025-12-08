/**
 * Utility functions for extracting video IDs from various video services
 * and creating video elements for WebXR playback
 */

export type VideoService = 'youtube' | 'vimeo' | 'direct';

export interface VideoInfo {
  service: VideoService;
  videoId: string | null;
  directUrl?: string;
}

/**
 * Detects video service from URL and extracts video ID
 */
export function parseVideoUrl(url: string): VideoInfo | null {
  if (!url) return null;

  url = url.trim();

  // Check for YouTube
  const youtubePatterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
    /youtube\.com\/watch\?.*v=([^&\n?#]+)/,
  ];

  for (const pattern of youtubePatterns) {
    const match = url.match(pattern);
    if (match && match[1]) {
      return { service: 'youtube', videoId: match[1] };
    }
  }

  // Check for Vimeo
  const vimeoPatterns = [
    /vimeo\.com\/(\d+)/,
    /vimeo\.com\/video\/(\d+)/,
    /player\.vimeo\.com\/video\/(\d+)/,
  ];

  for (const pattern of vimeoPatterns) {
    const match = url.match(pattern);
    if (match && match[1]) {
      return { service: 'vimeo', videoId: match[1] };
    }
  }

  // Check if it's already a direct video URL
  if (url.match(/\.(mp4|webm|ogg|mov)(\?|$)/i)) {
    return { service: 'direct', videoId: null, directUrl: url };
  }

  return null;
}

/**
 * Extracts YouTube video ID from various YouTube URL formats
 * @deprecated Use parseVideoUrl instead
 */
export function extractYouTubeVideoId(url: string): string | null {
  const info = parseVideoUrl(url);
  return info?.service === 'youtube' ? info.videoId : null;
}

/**
 * Gets Vimeo direct video URL using Vimeo oEmbed API
 * Note: Vimeo's direct video URLs are often protected. For production, consider using:
 * 1. Vimeo Player API with embed
 * 2. A Vimeo proxy service
 * 3. Vimeo API v3 with access token (for private videos)
 */
export async function getVimeoVideoUrl(videoId: string, accessToken?: string): Promise<string | null> {
  try {
    // Try Vimeo oEmbed API first (works for public videos)
    const oEmbedUrl = `https://vimeo.com/api/oembed.json?url=https://vimeo.com/${videoId}`;
    
    let response = await fetch(oEmbedUrl);
    
    if (response.ok) {
      const data = await response.json();
      // oEmbed doesn't provide direct video URLs, but we can try the thumbnail as fallback
      // For actual video playback, we need a different approach
      console.log('Vimeo oEmbed data retrieved, but direct video URLs require different method');
    }

    // Try Vimeo API v3 if access token is provided
    if (accessToken) {
      const apiUrl = `https://api.vimeo.com/videos/${videoId}`;
      const headers: HeadersInit = {
        'Authorization': `Bearer ${accessToken}`,
      };

      response = await fetch(apiUrl, { headers });
      
      if (response.ok) {
        const data = await response.json();
        // Vimeo API v3 response structure
        const files = data?.download || data?.files || [];
        
        // Prefer progressive (mp4) files
        const progressiveFile = files.find((f: any) => 
          f.quality && (f.type === 'video/mp4' || f.type?.includes('mp4'))
        );
        if (progressiveFile?.link) {
          return progressiveFile.link;
        }
        
        // Try HLS if available (may need special handling)
        const hlsFile = files.find((f: any) => f.type === 'application/x-mpegURL');
        if (hlsFile?.link) {
          return hlsFile.link;
        }
      }
    }

    console.warn('⚠️  Vimeo direct video URLs require:');
    console.warn('   1. Vimeo API v3 access token (for private videos)');
    console.warn('   2. A Vimeo proxy service (similar to YouTube)');
    console.warn('   3. Or use Vimeo Player API with iframe embedding');
    console.warn('💡 For now, consider using a Vimeo proxy service');
    
    return null;
  } catch (error) {
    console.error('Error fetching Vimeo video URL:', error);
    return null;
  }
}

/**
 * Creates a video element from a video URL (works for direct URLs, Vimeo, etc.)
 */
export function createVideoElement(videoUrl: string): HTMLVideoElement {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.loop = true;
  video.muted = true; 
  video.playsInline = true;
  video.setAttribute('playsinline', 'true');
  video.src = videoUrl;
  
  return video;
}

/**
 * Creates a video element for YouTube video playback
 * Note: Direct YouTube video playback in video elements is restricted by CORS.
 * This function creates a video element that can be used with a proxy service
 * or YouTube's direct video URLs (if available).
 * 
 * @deprecated Use createVideoElement with a proxy URL instead
 */
export function createYouTubeVideoElement(videoId: string): HTMLVideoElement {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.loop = true;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', 'true');

  console.warn('YouTube direct video playback requires a proxy service. Video ID:', videoId);
  console.warn('To enable video playback, integrate a YouTube proxy service or use YouTube Data API');

  return video;
}

//create a function to create a video element f

/**
 * Creates a video element from a direct video URL
 * Use this when you have a direct video stream URL (e.g., from a proxy service)
 */
export function createVideoElementFromUrl(videoUrl: string): HTMLVideoElement {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.loop = true;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', 'true');
  video.src = videoUrl;
  
  return video;
}

/**
 * Fetches YouTube video direct URL from a proxy service
 * 
 * Uses Supabase Edge Function by default, or a custom proxy URL if provided.
 * 
 * @param videoId YouTube video ID
 * @param proxyBaseUrl Optional base URL for your proxy service (default: uses Supabase from env)
 * @returns Promise resolving to direct video URL or null if unavailable
 */
export async function getYouTubeVideoUrl(
  videoId: string,
  proxyBaseUrl?: string | null
): Promise<string | null> {
  // Determine proxy service URL
  let proxyServiceUrl: string | null = null;

  if (proxyBaseUrl) {
    // Use provided custom proxy URL
    proxyServiceUrl = proxyBaseUrl.endsWith('/')
      ? `${proxyBaseUrl}${videoId}`
      : `${proxyBaseUrl}/${videoId}`;
  } else {
    // Try to use YouTube proxy service from environment (Railway, Render, etc.)
    const customProxyUrl = import.meta.env.VITE_YOUTUBE_PROXY_URL;
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;

    if (customProxyUrl) {
      // Use custom proxy URL from env (Railway service, etc.)
      proxyServiceUrl = customProxyUrl.endsWith('/')
        ? `${customProxyUrl}api/youtube/${videoId}`
        : `${customProxyUrl}/api/youtube/${videoId}`;
    } else if (supabaseUrl) {
      // Fallback: Use Supabase Edge Function (if no direct proxy URL is set)
      const supabaseBaseUrl = supabaseUrl.replace(/\/$/, ''); // Remove trailing slash
      proxyServiceUrl = `${supabaseBaseUrl}/functions/v1/youtube-proxy?videoId=${videoId}`;
    }
  }

  // Try common proxy URL patterns if no explicit URL is set
  const proxyUrls = proxyServiceUrl
    ? [proxyServiceUrl]
    : [
        // Common proxy service patterns (uncomment and configure as needed)
        // `https://your-proxy-service.com/api/youtube/${videoId}`,
        // `https://api.example.com/youtube/${videoId}/stream`,
      ];

  for (const url of proxyUrls) {
    try {
      console.log(`🔍 Trying to fetch YouTube video URL from: ${url}`);
      
      // Check if this is a Supabase Edge Function URL
      const isSupabaseFunction = url.includes('/functions/v1/');
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      
      // Build headers
      const headers: HeadersInit = {
        'Accept': 'application/json',
      };
      
      // Add Supabase auth headers if this is a Supabase function
      if (isSupabaseFunction && supabaseAnonKey) {
        headers['apikey'] = supabaseAnonKey;
        headers['Authorization'] = `Bearer ${supabaseAnonKey}`;
      }
      
      const response = await fetch(url, {
        method: 'GET',
        headers: headers,
      });

      if (response.ok) {
        const data = await response.json();
        // Handle different response formats
        const videoUrl = data.url || data.videoUrl || data.streamUrl || data.directUrl || data;
        
        if (typeof videoUrl === 'string' && videoUrl.startsWith('http')) {
          console.log('✅ YouTube video URL obtained from proxy:', videoUrl);
          return videoUrl;
        } else {
          console.warn('⚠️  Proxy service returned invalid URL format:', data);
        }
      } else {
        const errorText = await response.text();
        console.warn(`⚠️  Proxy service returned error (${response.status}):`, errorText);
      }
    } catch (error) {
      console.warn(`⚠️  Proxy service failed (${url}):`, error);
      continue;
    }
  }

  if (!proxyServiceUrl) {
    console.warn('⚠️  Could not fetch YouTube video URL from proxy service');
    console.warn('💡 To enable video playback, set up a YouTube proxy service:');
    console.warn('   1. Deploy the Python service (see backend/python/README.md)');
    console.warn('   2. Set VITE_YOUTUBE_PROXY_URL in your .env file');
    console.warn('   Example: VITE_YOUTUBE_PROXY_URL=https://your-app.up.railway.app');
    console.warn('   3. Or call youtubePlayer.setProxyBaseUrl("https://your-backend.com")');
    console.warn('   Note: The service URL should NOT include /api/youtube - that is added automatically');
  }
  
  return null;
}

