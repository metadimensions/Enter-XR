import * as THREE from 'three';
import { getYouTubeVideoUrl } from './youtubeVideo';

/**
 * VR YouTube Player using YouTube IFrame API
 * Handles YouTube video playback in WebXR/Three.js environments
 */
export class VRYouTubePlayer {
  private scene: THREE.Scene;
  private camera: THREE.Camera;
  private player: any = null; // YT.Player type
  private videoTexture: THREE.VideoTexture | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private isAPIReady: boolean = false;
  private onReadyCallback?: (texture: THREE.VideoTexture) => void;
  private onErrorCallback?: (error: Error) => void;
  private videoId: string = '';
  private proxyBaseUrl: string | null = null;

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    this.scene = scene;
    this.camera = camera;
  }

  /**
   * Set proxy service base URL for fetching direct video URLs
   */
  setProxyBaseUrl(url: string | null): void {
    this.proxyBaseUrl = url;
  }

  /**
   * Load YouTube video using IFrame API
   */
  async loadVideo(videoId: string, proxyBaseUrl?: string | null): Promise<THREE.VideoTexture> {
    this.videoId = videoId;
    if (proxyBaseUrl !== undefined) {
      this.proxyBaseUrl = proxyBaseUrl;
    }
    return new Promise(async (resolve, reject) => {
      this.onReadyCallback = (texture) => resolve(texture);
      this.onErrorCallback = (error) => reject(error);

      // Create container for YouTube iframe
      const container = document.createElement('div');
      container.id = `youtube-player-${videoId}`;
      container.style.position = 'absolute';
      container.style.width = '1280px';
      container.style.height = '720px';
      container.style.top = '-9999px'; // Hide off-screen
      container.style.left = '-9999px';
      document.body.appendChild(container);

      // Load YouTube IFrame API if not already loaded
      if (!window.YT) {
        await this.loadYouTubeAPI();
      }

      // Wait for API to be ready
      if (!this.isAPIReady) {
        await this.waitForAPIReady();
      }

      // Create YouTube player
      try {
        this.player = new window.YT.Player(container.id, {
          height: '720',
          width: '1280',
          videoId: videoId,
          playerVars: {
            autoplay: 1,
            controls: 0,
            mute: 1, // Start muted, unmute on user interaction
            loop: 1,
            modestbranding: 1,
            rel: 0,
            showinfo: 0,
          },
          events: {
            onReady: (event: any) => this.onPlayerReady(event),
            onStateChange: (event: any) => this.onPlayerStateChange(event),
            onError: (event: any) => this.onPlayerError(event),
          },
        });
      } catch (error) {
        console.error('Failed to create YouTube player:', error);
        reject(error);
      }
    });
  }

  /**
   * Load YouTube IFrame API script
   */
  private loadYouTubeAPI(): Promise<void> {
    return new Promise((resolve) => {
      if (window.YT && window.YT.Player) {
        this.isAPIReady = true;
        resolve();
        return;
      }

      // Set up callback for when API is ready
      window.onYouTubeIframeAPIReady = () => {
        this.isAPIReady = true;
        resolve();
      };

      // Load the script
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      const firstScriptTag = document.getElementsByTagName('script')[0];
      if (firstScriptTag && firstScriptTag.parentNode) {
        firstScriptTag.parentNode.insertBefore(tag, firstScriptTag);
      } else {
        document.head.appendChild(tag);
      }
    });
  }

  /**
   * Wait for YouTube API to be ready
   */
  private waitForAPIReady(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isAPIReady) {
        resolve();
        return;
      }

      const checkReady = setInterval(() => {
        if (window.YT && window.YT.Player) {
          this.isAPIReady = true;
          clearInterval(checkReady);
          resolve();
        }
      }, 100);

      // Timeout after 10 seconds
      setTimeout(() => {
        clearInterval(checkReady);
        if (!this.isAPIReady) {
          reject(new Error('YouTube API failed to load'));
        }
      }, 10000);
    });
  }

  /**
   * Called when YouTube player is ready
   */
  private async onPlayerReady(event: any): Promise<void> {
    console.log('✅ YouTube player ready');
    
    // Try to extract video element from iframe
    // This may work in some browsers, but YouTube's iframe has CORS restrictions
    const container = document.querySelector(`[id^="youtube-player-"]`);
    let video: HTMLVideoElement | null = null;
    
    if (container) {
      // Try to find video element inside iframe
      const iframe = container.querySelector('iframe') as HTMLIFrameElement;
      if (iframe) {
        try {
          // Try to access iframe content (may fail due to CORS)
          const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
          if (iframeDoc) {
            video = iframeDoc.querySelector('video');
            if (video) {
              console.log('✅ Found video element in YouTube iframe');
              video.crossOrigin = 'anonymous';
              video.loop = true;
              video.muted = true;
              video.playsInline = true;
              video.setAttribute('playsinline', 'true');
            }
          }
        } catch (e) {
          console.warn('⚠️  Cannot access iframe content (CORS restriction):', e);
        }
      }
    }
    
    // If we couldn't extract video from iframe, try to get direct URL from proxy service
    if (!video) {
      console.log('🔍 Attempting to fetch direct video URL from proxy service...');
      
      try {
        const directVideoUrl = await getYouTubeVideoUrl(this.videoId, this.proxyBaseUrl);
        
        if (directVideoUrl) {
          console.log('✅ Got direct video URL from proxy service');
          video = document.createElement('video');
          video.crossOrigin = 'anonymous';
          video.loop = true;
          video.muted = true;
          video.playsInline = true;
          video.setAttribute('playsinline', 'true');
          video.src = directVideoUrl;
          
          // Wait for video to load
          video.addEventListener('loadedmetadata', () => {
            console.log('✅ Video metadata loaded, starting playback');
            video?.play().catch((err) => {
              console.warn('⚠️  Video autoplay failed:', err);
            });
          });
          
          video.addEventListener('error', (e) => {
            console.error('❌ Video loading error:', e);
          });
          
          video.load();
        } else {
          // No proxy service available - create placeholder
          console.warn('⚠️  Could not get direct video URL from proxy service');
          console.warn('💡 YouTube IFrame API is controlling audio playback');
          console.warn('💡 For video texture, set up a YouTube proxy service:');
          console.warn('   - Backend endpoint: GET /api/youtube/{videoId}');
          console.warn('   - Returns: { "url": "https://...direct-video-url..." }');
          console.warn('   - Then call: youtubePlayer.setProxyBaseUrl("https://your-backend.com/api/youtube")');
          
          video = document.createElement('video');
          video.crossOrigin = 'anonymous';
          video.loop = true;
          video.muted = true;
          video.playsInline = true;
          video.setAttribute('playsinline', 'true');
        }
      } catch (error) {
        console.error('❌ Error fetching video URL from proxy:', error);
        // Fallback to placeholder
        video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.loop = true;
        video.muted = true;
        video.playsInline = true;
        video.setAttribute('playsinline', 'true');
      }
    }
    
    this.videoElement = video;
    
    // Create texture
    const texture = new THREE.VideoTexture(video);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.format = THREE.RGBAFormat;
    texture.flipY = false;
    
    this.videoTexture = texture;
    
    if (this.onReadyCallback) {
      this.onReadyCallback(texture);
    }
  }

  /**
   * Handle player state changes
   */
  private onPlayerStateChange(event: any): void {
    const states: { [key: string]: string } = {
      '-1': 'UNSTARTED',
      '0': 'ENDED',
      '1': 'PLAYING',
      '2': 'PAUSED',
      '3': 'BUFFERING',
      '5': 'CUED',
    };
    
    const stateKey = String(event.data);
    console.log('YouTube player state:', states[stateKey] || event.data);
    
    if (event.data === window.YT.PlayerState.PLAYING) {
      console.log('▶️  YouTube video playing');
    }
  }

  /**
   * Handle player errors
   */
  private onPlayerError(event: any): void {
    const errors: { [key: string]: string } = {
      '2': 'Invalid video ID',
      '5': 'HTML5 player error',
      '100': 'Video not found',
      '101': 'Video not allowed to be played in embedded players',
      '150': 'Video not allowed to be played in embedded players',
    };
    
    const errorKey = String(event.data);
    const errorMsg = errors[errorKey] || `Unknown error: ${event.data}`;
    console.error('❌ YouTube player error:', errorMsg);
    
    if (this.onErrorCallback) {
      this.onErrorCallback(new Error(errorMsg));
    }
  }

  /**
   * Get current playback time
   */
  getCurrentTime(): number {
    if (this.player && typeof this.player.getCurrentTime === 'function') {
      return this.player.getCurrentTime();
    }
    return 0;
  }

  /**
   * Get video element (may be null if not accessible due to CORS)
   */
  getVideoElement(): HTMLVideoElement | null {
    return this.videoElement;
  }

  /**
   * Get video texture
   */
  getVideoTexture(): THREE.VideoTexture | null {
    return this.videoTexture;
  }

  /**
   * Play video
   */
  play(): void {
    if (this.player && typeof this.player.playVideo === 'function') {
      this.player.playVideo();
    }
  }

  /**
   * Pause video
   */
  pause(): void {
    if (this.player && typeof this.player.pauseVideo === 'function') {
      this.player.pauseVideo();
    }
  }

  /**
   * Unmute video (requires user interaction)
   */
  unmute(): void {
    if (this.player && typeof this.player.unMute === 'function') {
      this.player.unMute();
      console.log('🔊 YouTube video unmuted');
    }
  }

  /**
   * Get video duration
   */
  getDuration(): number {
    if (this.player && typeof this.player.getDuration === 'function') {
      return this.player.getDuration();
    }
    return 0;
  }

  /**
   * Seek to specific time
   */
  seekTo(seconds: number): void {
    if (this.player && typeof this.player.seekTo === 'function') {
      this.player.seekTo(seconds, true);
    }
  }

  /**
   * Cleanup
   */
  dispose(): void {
    if (this.player && typeof this.player.destroy === 'function') {
      this.player.destroy();
    }
    
    if (this.videoTexture) {
      this.videoTexture.dispose();
    }
    
    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.src = '';
      this.videoElement.load();
    }
    
    // Remove iframe container
    const containers = document.querySelectorAll('[id^="youtube-player-"]');
    containers.forEach(container => container.remove());
  }
}

// Type declarations for YouTube IFrame API
declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

