import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js';

export class VRYouTubePlayer {
  private scene: THREE.Scene;
  private camera: THREE.Camera;
  private player: any = null;
  private container: HTMLDivElement | null = null;
  private css3dRenderer: CSS3DRenderer | null = null;
  private css3dObject: CSS3DObject | null = null;
  private isAPIReady: boolean = false;
  private onReadyCallback?: () => void;
  private onErrorCallback?: (error: Error) => void;
  private videoId: string = '';
  private blocker: HTMLDivElement | null = null;
  
  private playbackStartTime: number = 0;
  private isPlaying: boolean = false;
  private pausedAt: number = 0;

  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    this.scene = scene;
    this.camera = camera;
  }
  

  getCSS3DRenderer(): CSS3DRenderer | null {
    return this.css3dRenderer;
  }

  async loadVideo(videoId: string, screenPosition: THREE.Vector3 = new THREE.Vector3(0, 1.4, -2.0)): Promise<void> {
    this.videoId = videoId;
    return new Promise(async (resolve, reject) => {
      this.onReadyCallback = () => resolve();
      this.onErrorCallback = (error) => reject(error);

      this.setupCSS3DRenderer();

      const pixelWidth = 1280;
      const pixelHeight = 720;
      const worldWidth = 1.6; 
      const worldHeight = 0.9; 

      const container = document.createElement('div');
      container.id = `youtube-player-${videoId}`;
      container.style.width = `${pixelWidth}px`;
      container.style.height = `${pixelHeight}px`;
      container.style.backgroundColor = '#000';
      container.style.overflow = 'hidden';
      container.style.pointerEvents = 'auto';
      this.container = container;

      const iframe = document.createElement('iframe');
      iframe.style.width = `${pixelWidth}px`;
      iframe.style.height = `${pixelHeight}px`;
      iframe.style.border = '0';
      iframe.style.pointerEvents = 'auto';
      iframe.allow = 'autoplay; encrypted-media';
      iframe.src = `https://www.youtube.com/embed/${videoId}?rel=0&autoplay=1&mute=1&controls=1&modestbranding=1`;
      container.appendChild(iframe);

      this.css3dObject = new CSS3DObject(container);
      
      const scale = worldWidth / pixelWidth;
      this.css3dObject.scale.set(scale, scale, scale);
      this.css3dObject.position.copy(screenPosition);
      
      this.scene.add(this.css3dObject);
    

      setTimeout(() => {
        this.playbackStartTime = Date.now();
        this.isPlaying = true;
      }, 3000); 

      if (this.onReadyCallback) {
        this.onReadyCallback();
      }
    });
  }
  

  private setupCSS3DRenderer(): void {
    if (this.css3dRenderer) return;
    
    this.css3dRenderer = new CSS3DRenderer();
    this.css3dRenderer.setSize(window.innerWidth, window.innerHeight);
    this.css3dRenderer.domElement.style.position = 'absolute';
    this.css3dRenderer.domElement.style.top = '0';
    this.css3dRenderer.domElement.style.left = '0';
    this.css3dRenderer.domElement.style.pointerEvents = 'auto';
    
  
    const container = document.body;
    container.appendChild(this.css3dRenderer.domElement);
    
    this.blocker = document.createElement('div');
    this.blocker.style.position = 'absolute';
    this.blocker.style.top = '0';
    this.blocker.style.left = '0';
    this.blocker.style.width = '100%';
    this.blocker.style.height = '100%';
    this.blocker.style.display = 'none';
    this.css3dRenderer.domElement.appendChild(this.blocker);
    
    document.addEventListener('mousedown', () => {
      if (this.blocker) this.blocker.style.display = 'block';
    });
    document.addEventListener('mouseup', () => {
      if (this.blocker) this.blocker.style.display = 'none';
    });
    
    window.addEventListener('resize', () => {
      if (this.css3dRenderer) {
        this.css3dRenderer.setSize(window.innerWidth, window.innerHeight);
      }
    });
  }
  
  render(): void {
    if (this.isXRActive) return;
    
    if (this.css3dRenderer) {
      this.css3dRenderer.render(this.scene, this.camera);
    }
  }
  
  private isXRActive: boolean = false;
  
  setXRMode(active: boolean): void {
    this.isXRActive = active;
    
    if (this.css3dRenderer) {
      this.css3dRenderer.domElement.style.display = active ? 'none' : 'block';
    }
  }

  private loadYouTubeAPI(): Promise<void> {
    return new Promise((resolve) => {
      if (window.YT && window.YT.Player) {
        this.isAPIReady = true;
        resolve();
        return;
      }

     
      window.onYouTubeIframeAPIReady = () => {
        this.isAPIReady = true;
        resolve();
      };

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

      setTimeout(() => {
        clearInterval(checkReady);
        if (!this.isAPIReady) {
          reject(new Error('YouTube API failed to load'));
        }
      }, 10000);
    });
  }


  private onPlayerReady(event: any): void {
    if (this.onReadyCallback) {
      this.onReadyCallback();
    }
  }
  

  setPosition(position: THREE.Vector3): void {
    if (this.css3dObject) {
      this.css3dObject.position.copy(position);
    }
  }
  
  setVisible(visible: boolean): void {
    if (this.css3dObject) {
      this.css3dObject.visible = visible;
    }
  }
  

  setImmersiveMode(enabled: boolean): void {
    if (!this.css3dObject) return;
    
    if (enabled) {
      const scale = 2.5 / 1280; 
      this.css3dObject.scale.set(scale, scale, scale);
      this.css3dObject.position.set(0, 1.4, -1.2); 
    } else {
      const scale = 1.6 / 1280;
      this.css3dObject.scale.set(scale, scale, scale);
      this.css3dObject.position.set(0, 1.4, -2.0);
    }
  }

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
  }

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
    
    if (this.onErrorCallback) {
      this.onErrorCallback(new Error(errorMsg));
    }
  }


  getCurrentTime(): number {
    if (this.player && typeof this.player.getCurrentTime === 'function') {
      return this.player.getCurrentTime();
    }
    
    if (this.isPlaying && this.playbackStartTime > 0) {
      const elapsed = (Date.now() - this.playbackStartTime) / 1000;
      return elapsed;
    }
    
    return this.pausedAt;
  }


  play(): void {
    if (this.player && typeof this.player.playVideo === 'function') {
      this.player.playVideo();
    }
  }

  pause(): void {
    if (this.player && typeof this.player.pauseVideo === 'function') {
      this.player.pauseVideo();
    }
  }

  unmute(): void {
    if (this.player && typeof this.player.unMute === 'function') {
      this.player.unMute();
    }
  }

  getDuration(): number {
    if (this.player && typeof this.player.getDuration === 'function') {
      return this.player.getDuration();
    }
    return 0;
  }

  seekTo(seconds: number): void {
    if (this.player && typeof this.player.seekTo === 'function') {
      this.player.seekTo(seconds, true);
    }
  }

  dispose(): void {
    if (this.player && typeof this.player.destroy === 'function') {
      this.player.destroy();
    }
    this.player = null;
    
    if (this.css3dObject) {
      this.scene.remove(this.css3dObject);
      this.css3dObject = null;
    }
    
    if (this.css3dRenderer && this.css3dRenderer.domElement.parentNode) {
      this.css3dRenderer.domElement.parentNode.removeChild(this.css3dRenderer.domElement);
      this.css3dRenderer = null;
    }
    
    if (this.blocker && this.blocker.parentNode) {
      this.blocker.parentNode.removeChild(this.blocker);
      this.blocker = null;
    }
    
    this.container = null;
  }
}

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}
