export type VideoService = 'youtube' | 'vimeo' | 'direct';

export interface VideoInfo {
  service: VideoService;
  videoId: string | null;
  directUrl?: string;
}

export function parseVideoUrl(url: string): VideoInfo | null {
  if (!url) return null;

  url = url.trim();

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

  if (url.match(/\.(mp4|webm|ogg|mov)(\?|$)/i)) {
    return { service: 'direct', videoId: null, directUrl: url };
  }

  return null;
}

export function extractYouTubeVideoId(url: string): string | null {
  const info = parseVideoUrl(url);
  return info?.service === 'youtube' ? info.videoId : null;
}

export async function getVimeoVideoUrl(videoId: string, accessToken?: string): Promise<string | null> {
  try {
    const oEmbedUrl = `https://vimeo.com/api/oembed.json?url=https://vimeo.com/${videoId}`;
    
    let response = await fetch(oEmbedUrl);
    
    if (response.ok) {
      const data = await response.json();
    }

    if (accessToken) {
      const apiUrl = `https://api.vimeo.com/videos/${videoId}`;
      const headers: HeadersInit = {
        'Authorization': `Bearer ${accessToken}`,
      };

      response = await fetch(apiUrl, { headers });
      
      if (response.ok) {
        const data = await response.json();
        const files = data?.download || data?.files || [];
        
        const progressiveFile = files.find((f: any) => 
          f.quality && (f.type === 'video/mp4' || f.type?.includes('mp4'))
        );
        if (progressiveFile?.link) {
          return progressiveFile.link;
        }
        
        const hlsFile = files.find((f: any) => f.type === 'application/x-mpegURL');
        if (hlsFile?.link) {
          return hlsFile.link;
        }
      }
    }
    
    return null;
  } catch (error) {
    return null;
  }
}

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

export function createYouTubeVideoElement(videoId: string): HTMLVideoElement {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.loop = true;
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', 'true');

  return video;
}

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

export async function getYouTubeVideoUrl(
  videoId: string,
  proxyBaseUrl?: string | null
): Promise<string | null> {
  let proxyServiceUrl: string | null = null;

  if (proxyBaseUrl) {
    proxyServiceUrl = proxyBaseUrl.endsWith('/')
      ? `${proxyBaseUrl}${videoId}`
      : `${proxyBaseUrl}/${videoId}`;
  } else {
    const customProxyUrl = import.meta.env.VITE_YOUTUBE_PROXY_URL;
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;

    if (customProxyUrl) {
      proxyServiceUrl = customProxyUrl.endsWith('/')
        ? `${customProxyUrl}api/youtube/${videoId}/stream`
        : `${customProxyUrl}/api/youtube/${videoId}/stream`;
    } else if (supabaseUrl) {
      const supabaseBaseUrl = supabaseUrl.replace(/\/$/, '');
      proxyServiceUrl = `${supabaseBaseUrl}/functions/v1/youtube-proxy?videoId=${videoId}`;
    }
  }

  const proxyUrls = proxyServiceUrl
    ? [proxyServiceUrl]
    : [];

  for (const url of proxyUrls) {
    try {
      const isSupabaseFunction = url.includes('/functions/v1/');
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      
      const headers: HeadersInit = {
        'Accept': 'application/json',
      };
      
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
        const videoUrl = data.url || data.videoUrl || data.streamUrl || data.directUrl || data;
        
        if (typeof videoUrl === 'string' && videoUrl.startsWith('http')) {
          return videoUrl;
        }
      }
    } catch (error) {
      continue;
    }
  }
  
  return null;
}
