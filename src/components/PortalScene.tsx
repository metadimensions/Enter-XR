import React, { useEffect, useRef } from 'react';
import {
  World,
  SessionMode,
  AssetManifest,
} from '@iwsdk/core';
import * as THREE from 'three';
import createCurvedScreen from './CurvedScreen';
import { parseVideoUrl, getVimeoVideoUrl, createVideoElement } from '../utils/youtubeVideo';
import { FactCard, generateFactCards, getActiveFactCard } from '../utils/factCards';
import { createFactCardMesh, animateFactCardAppear, animateFactCardDisappear } from './FactCard';
import { VRYouTubePlayer } from '../utils/vrYouTubePlayer';

interface PortalSceneProps {
  youtubeUrl: string; // Can be YouTube, Vimeo, or direct video URL
  onExit: () => void;
}

function PortalScene({ youtubeUrl, onExit }: PortalSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<any>(null);
  const portalRef = useRef<THREE.Group | null>(null);
  const screenRef = useRef<THREE.Mesh | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoTextureRef = useRef<THREE.VideoTexture | null>(null);
  const youtubePlayerRef = useRef<VRYouTubePlayer | null>(null);
  const animationFrameIdRef = useRef<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  
  // Controls state
  const keysRef = useRef<{ [key: string]: boolean }>({});
  const isPointerLockedRef = useRef(false);
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'XYZ'));
  
  // Portal animation state
  const [hasEnteredPortal, setHasEnteredPortal] = React.useState(false);
  const hasEnteredPortalRef = useRef(false);
  const isAnimatingRef = useRef(false);
  const originalCameraPositionRef = useRef<THREE.Vector3 | null>(null);
  const originalCameraRotationRef = useRef<THREE.Euler | null>(null);
  const portalMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  
  // Fact card state
  const factCardsRef = useRef<FactCard[]>([]);
  const currentFactCardRef = useRef<THREE.Mesh | null>(null);
  const activeFactCardRef = useRef<FactCard | null>(null);
  
  // Portal light references
  const portalLight1Ref = useRef<THREE.PointLight | null>(null);
  const portalLight2Ref = useRef<THREE.PointLight | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const assets: AssetManifest = {};

    World.create(containerRef.current, {
      assets,
      xr: {
        sessionMode: SessionMode.ImmersiveVR,
        offer: 'always',
        features: { handTracking: false, layers: true },
      },
      features: {
        locomotion: { useWorker: false },
        grabbing: false,
        physics: false,
        sceneUnderstanding: false,
      },
    }).then((world) => {
      worldRef.current = world;
      const { camera, scene } = world;

     
      camera.position.set(0, 1.6, 3);
      camera.rotation.set(0, 0, 0);

      const portalGroup = new THREE.Group();
      portalRef.current = portalGroup;
      
      const portalGeometry = new THREE.TorusGeometry(1.5, 0.2, 32, 100);

      const portalMaterial = new THREE.MeshStandardMaterial({
        color: 0x4a9eff,
        emissive: 0x2a7fff,
        emissiveIntensity: 2.5,
        metalness: 0.9,
        roughness: 0.1,
        transparent: true,
        opacity: 1.0,
      });

      const portalRing = new THREE.Mesh(portalGeometry, portalMaterial);
      portalGroup.add(portalRing);

      // Add multiple rings for depth effect with enhanced glow
      const innerRingMaterial = new THREE.MeshStandardMaterial({
        color: 0x6bb5ff,
        emissive: 0x4a9eff,
        emissiveIntensity: 3.0,
        metalness: 0.95,
        roughness: 0.05,
        transparent: true,
        opacity: 1.0,
      });
      const innerRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.2, 0.15, 32, 100),
        innerRingMaterial
      );
      portalGroup.add(innerRing);
      
      // Add outer glow ring for extra depth
      const outerRingMaterial = new THREE.MeshStandardMaterial({
        color: 0x3a8eff,
        emissive: 0x1a5fff,
        emissiveIntensity: 1.5,
        metalness: 0.8,
        roughness: 0.2,
        transparent: true,
        opacity: 0.6,
      });
      const outerRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.8, 0.25, 32, 100),
        outerRingMaterial
      );
      portalGroup.add(outerRing);
      
      // Store materials for animation
      portalMaterialsRef.current = [portalMaterial, innerRingMaterial, outerRingMaterial];
      //Position portal in front of camera

      // Position portal in front of camera
      portalGroup.position.set(0, 1.6, -1);
      portalGroup.rotateY(Math.PI); // Face camera
      
      // Store original camera position and rotation
      originalCameraPositionRef.current = camera.position.clone();
      originalCameraRotationRef.current = camera.rotation.clone();
      
      // Portal enter animation function
      const enterPortal = () => {
        if (isAnimatingRef.current || hasEnteredPortalRef.current) return;
        isAnimatingRef.current = true;
        
        const startTime = Date.now();
        const duration = 2000; // 2 seconds animation
        const startScale = portalGroup.scale.x;
        const targetScale = 5.0; // Portal expands
        const startOpacity = 1.0;
        const targetOpacity = 0.0; // Fade out
        
        const startCamPos = camera.position.clone();
        const targetCamPos = new THREE.Vector3(0, 1.4, -2.0); // Inside the video sphere
        const startCamRot = camera.rotation.clone();
        const targetCamRot = new THREE.Euler(0, 0, 0); // Face forward
        
        const animate = () => {
          const elapsed = Date.now() - startTime;
          const progress = Math.min(elapsed / duration, 1.0);
          
          // Easing function (ease-in-out)
          const easeProgress = progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;
          
          // Animate portal scale
          const currentScale = startScale + (targetScale - startScale) * easeProgress;
          portalGroup.scale.setScalar(currentScale);
          
          // Animate portal opacity
          const currentOpacity = startOpacity + (targetOpacity - startOpacity) * easeProgress;
          portalMaterialsRef.current.forEach(material => {
            material.opacity = currentOpacity;
          });
          
          // Animate camera position
          camera.position.lerpVectors(startCamPos, targetCamPos, easeProgress);
          
          // Animate camera rotation
          camera.rotation.x = startCamRot.x + (targetCamRot.x - startCamRot.x) * easeProgress;
          camera.rotation.y = startCamRot.y + (targetCamRot.y - startCamRot.y) * easeProgress;
          camera.rotation.z = startCamRot.z + (targetCamRot.z - startCamRot.z) * easeProgress;
          
          if (progress < 1.0) {
            requestAnimationFrame(animate);
          } else {
            hasEnteredPortalRef.current = true;
            setHasEnteredPortal(true);
            isAnimatingRef.current = false;
            // Disable portal lights when inside to remove center glow
            if (portalLight1Ref.current) portalLight1Ref.current.intensity = 0;
            if (portalLight2Ref.current) portalLight2Ref.current.intensity = 0;
            console.log('✅ Entered portal - now inside video sphere');
          }
        };
        
        animate();
      };
      
      // Portal exit animation function
      const exitPortal = () => {
        if (isAnimatingRef.current || !hasEnteredPortalRef.current) return;
        isAnimatingRef.current = true;
        
        const startTime = Date.now();
        const duration = 2000; // 2 seconds animation
        const startScale = portalGroup.scale.x;
        const targetScale = 1.0; // Portal returns to normal
        const startOpacity = 0.0;
        const targetOpacity = 1.0; // Fade in
        
        const startCamPos = camera.position.clone();
        const targetCamPos = originalCameraPositionRef.current || new THREE.Vector3(0, 1.6, 3);
        const startCamRot = camera.rotation.clone();
        const targetCamRot = originalCameraRotationRef.current || new THREE.Euler(0, 0, 0);
        
        const animate = () => {
          const elapsed = Date.now() - startTime;
          const progress = Math.min(elapsed / duration, 1.0);
          
          // Easing function (ease-in-out)
          const easeProgress = progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;
          
          // Animate portal scale
          const currentScale = startScale + (targetScale - startScale) * easeProgress;
          portalGroup.scale.setScalar(currentScale);
          
          // Animate portal opacity
          const currentOpacity = startOpacity + (targetOpacity - startOpacity) * easeProgress;
          portalMaterialsRef.current.forEach(material => {
            material.opacity = currentOpacity;
          });
          
          // Animate camera position
          camera.position.lerpVectors(startCamPos, targetCamPos, easeProgress);
          
          // Animate camera rotation
          camera.rotation.x = startCamRot.x + (targetCamRot.x - startCamRot.x) * easeProgress;
          camera.rotation.y = startCamRot.y + (targetCamRot.y - startCamRot.y) * easeProgress;
          camera.rotation.z = startCamRot.z + (targetCamRot.z - targetCamRot.z) * easeProgress;
          
          if (progress < 1.0) {
            requestAnimationFrame(animate);
          } else {
            hasEnteredPortalRef.current = false;
            setHasEnteredPortal(false);
            isAnimatingRef.current = false;
            // Re-enable portal lights when exiting
            if (portalLight1Ref.current) portalLight1Ref.current.intensity = 1.2;
            if (portalLight2Ref.current) portalLight2Ref.current.intensity = 0.8;
            console.log('✅ Exited portal - returned to original position');
          }
        };
        
        animate();
      };
      
      // Portal interaction: Click or proximity detection
      const checkPortalInteraction = () => {
        if (!portalGroup || !camera) return;
        
        // Calculate distance from camera to portal
        const portalPosition = portalGroup.position;
        const cameraPosition = camera.position;
        const distance = cameraPosition.distanceTo(portalPosition);
        
        // Trigger enter if close enough (within 1.5 units) and not already entered
        if (distance < 1.5 && !hasEnteredPortalRef.current && !isAnimatingRef.current) {
          enterPortal();
        }
      };
      
      // Add click handler for portal interaction
      const handlePortalClick = (event: MouseEvent) => {
        if (isAnimatingRef.current) return;
        
        // Simple click detection - can be enhanced with raycasting
        if (!hasEnteredPortalRef.current) {
          enterPortal();
        }
      };
      
      // Add keyboard handler for exit (E key)
      const handleExitKey = (e: KeyboardEvent) => {
        if (e.key.toLowerCase() === 'e' && hasEnteredPortalRef.current && !isAnimatingRef.current) {
          exitPortal();
        }
      };
      
      window.addEventListener('click', handlePortalClick);
      window.addEventListener('keydown', handleExitKey);

      // Parse video URL and create video texture
      let videoTexture: THREE.VideoTexture | undefined;
      let handleUnmuteRef: (() => void) | null = null;
      
      if (youtubeUrl) {
        const videoInfo = parseVideoUrl(youtubeUrl);
        
        // Initialize fact cards for this video
        factCardsRef.current = generateFactCards(youtubeUrl, videoInfo?.videoId || undefined);
        console.log(`📚 Loaded ${factCardsRef.current.length} fact cards for video`);
        
        if (videoInfo) {
          console.log(`📹 Video detected: ${videoInfo.service}`, videoInfo.videoId || videoInfo.directUrl);
          
          // Create video element
          const video = document.createElement('video');
          video.crossOrigin = 'anonymous';
          video.loop = true;
          video.muted = true; // Start muted for autoplay (will unmute on user interaction)
          video.playsInline = true;
          video.setAttribute('playsinline', 'true');
          
          // Unmute video after user interaction (click, keypress, etc.)
          const unmuteVideo = () => {
            if (video.muted) {
              video.muted = false;
              console.log('🔊 Audio unmuted');
            }
          };
          
          // Unmute on any user interaction
          const handleUnmute = () => {
            unmuteVideo();
            // Remove listeners after first interaction
            window.removeEventListener('click', handleUnmute);
            window.removeEventListener('keydown', handleUnmute);
            window.removeEventListener('mousedown', handleUnmute);
            window.removeEventListener('touchstart', handleUnmute);
            handleUnmuteRef = null; // Clear reference after unmuting
          };
          
          handleUnmuteRef = handleUnmute; // Store reference for cleanup
          window.addEventListener('click', handleUnmute);
          window.addEventListener('keydown', handleUnmute);
          window.addEventListener('mousedown', handleUnmute);
          window.addEventListener('touchstart', handleUnmute);
          
          // Handle different video services
          if (videoInfo.service === 'direct' && videoInfo.directUrl) {
            // Direct video URL - works immediately
            console.log('✅ Using direct video URL');
            video.src = videoInfo.directUrl;
            
          } else if (videoInfo.service === 'vimeo' && videoInfo.videoId) {
            // Vimeo - try to fetch direct video URL from API
            // Note: Vimeo's direct URLs are often protected, so a proxy service may be needed
            console.log('📹 Attempting to fetch Vimeo video URL...');
            
            // Option 1: Try Vimeo API (may require access token for private videos)
            getVimeoVideoUrl(videoInfo.videoId)
              .then((videoUrl) => {
                if (videoUrl) {
                  console.log('✅ Vimeo video URL obtained:', videoUrl);
                  video.src = videoUrl;
                  video.load();
                  video.play().catch((err) => {
                    console.warn('⚠️  Video autoplay failed:', err);
                  });
                } else {
                  // Option 2: Use a Vimeo proxy service (recommended for production)
                  console.warn('⚠️  Vimeo direct URLs are often protected');
                  console.warn('💡 Recommended: Use a Vimeo proxy service');
                  console.warn(`   video.src = 'https://your-proxy-service.com/api/vimeo/${videoInfo.videoId}';`);
                  console.warn('💡 Or use Vimeo API v3 with access token for private videos');
                  
                  // Uncomment and configure when you have a proxy service:
                  // video.src = `https://your-proxy-service.com/api/vimeo/${videoInfo.videoId}`;
                }
              })
              .catch((err) => {
                console.error('❌ Error fetching Vimeo video:', err);
                console.warn('💡 Consider using a Vimeo proxy service');
              });
            
          } else if (videoInfo.service === 'youtube' && videoInfo.videoId) {
            // YouTube - use IFrame API
            console.log('📹 Loading YouTube video with IFrame API:', videoInfo.videoId);
            
            // Create YouTube player
            const youtubePlayer = new VRYouTubePlayer(scene, camera);
            youtubePlayerRef.current = youtubePlayer;
            
            // Proxy service URL is automatically detected from environment variables:
            // - VITE_SUPABASE_URL (for Supabase Edge Function)
            // - VITE_YOUTUBE_PROXY_URL (for custom proxy)
            // Or you can set it manually:
            // youtubePlayer.setProxyBaseUrl('https://your-backend.com/api/youtube');
            
            // Load video and get texture (will try proxy service if available)
            youtubePlayer.loadVideo(videoInfo.videoId)
              .then((texture) => {
                console.log('✅ YouTube IFrame API player loaded');
                videoTextureRef.current = texture;
                videoTexture = texture;
                
                // Update screen material with YouTube texture
                if (screenRef.current && screenRef.current.material instanceof THREE.MeshStandardMaterial) {
                  screenRef.current.material.map = texture;
                  screenRef.current.material.needsUpdate = true;
                }
                
                // Unmute on user interaction
                const handleYouTubeUnmute = () => {
                  if (youtubePlayerRef.current) {
                    youtubePlayerRef.current.unmute();
                  }
                  window.removeEventListener('click', handleYouTubeUnmute);
                  window.removeEventListener('keydown', handleYouTubeUnmute);
                  window.removeEventListener('mousedown', handleYouTubeUnmute);
                  window.removeEventListener('touchstart', handleYouTubeUnmute);
                };
                
                window.addEventListener('click', handleYouTubeUnmute);
                window.addEventListener('keydown', handleYouTubeUnmute);
                window.addEventListener('mousedown', handleYouTubeUnmute);
                window.addEventListener('touchstart', handleYouTubeUnmute);
                
                console.log('💡 YouTube IFrame API is controlling playback');
                console.warn('⚠️  Note: Video texture may be placeholder - YouTube IFrame API has limited video element access');
                console.warn('💡 For full video texture support, integrate with YouTube proxy service');
              })
              .catch((err) => {
                console.error('❌ Failed to load YouTube player:', err);
                console.warn('💡 YouTube videos require a proxy service or IFrame API');
              });
            
            // Create placeholder texture for now (YouTube IFrame API doesn't expose video element directly)
            // The actual video playback is controlled by the IFrame API
            const placeholderTexture = new THREE.VideoTexture(video);
            placeholderTexture.minFilter = THREE.LinearFilter;
            placeholderTexture.magFilter = THREE.LinearFilter;
            placeholderTexture.format = THREE.RGBAFormat;
            placeholderTexture.flipY = false;
            
            videoTextureRef.current = placeholderTexture;
            videoRef.current = video;
            videoTexture = placeholderTexture;
            
            // Continue with rest of setup (texture is already created above)
          }
          
          // Create video texture with proper settings (for non-YouTube videos)
          const texture = new THREE.VideoTexture(video);
          texture.minFilter = THREE.LinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.format = THREE.RGBAFormat;
          texture.flipY = false; // Fix texture flipping
          
          videoTextureRef.current = texture;
          videoRef.current = video;
          
          const updateVideoAspectRatio = () => {
            if (video.videoWidth && video.videoHeight && screenRef.current) {
              const aspect = video.videoWidth / video.videoHeight;
              console.log(`📐 Video aspect ratio: ${aspect.toFixed(2)} (${video.videoWidth}x${video.videoHeight})`);
              
              const baseWidth = 1.6; 
              const targetHeight = baseWidth / aspect; 
              const defaultHeight = 1.6 * (9 / 16); 
              const scaleY = targetHeight / defaultHeight;
              
              screenRef.current.scale.set(1, scaleY, 1);
              console.log(`✅ Screen scaled to match video: height scale = ${scaleY.toFixed(2)} (target height: ${targetHeight.toFixed(2)})`);
            }
          };

          
          // Try to load and play the video (for direct URLs)
          if (videoInfo.service === 'direct') {
            video.addEventListener('loadedmetadata', () => {
              updateVideoAspectRatio();
            });

            //try to load and play the video for the error and the sucessfull loading of the video
            //and the autoplay of the video
            //and the error of the video
            //add the video to the screenRef.curretn
            
            video.addEventListener('loadeddata', () => {
              updateVideoAspectRatio();
              console.log('✅ Video loaded successfully');
              video.play().then(() => {
                console.log('▶️  Video playing (muted for autoplay - will unmute on user interaction)');
              }).catch((err) => {
                console.warn('⚠️  Video autoplay failed:', err);
              });
            });
            
            video.addEventListener('error', (e) => {
              console.error('❌ Video loading error:', e);
            });
          } else {
            video.addEventListener('loadedmetadata', updateVideoAspectRatio);
            video.addEventListener('loadeddata', updateVideoAspectRatio);
          }
          
          videoTexture = texture;
        } else {
          console.warn('⚠️  Could not parse video URL:', youtubeUrl);
          console.warn('💡 Supported formats: YouTube, Vimeo, or direct video URLs (.mp4, .webm, etc.)');
        }
      }

      // Create curved screen as a cylinder segment inside the portal
      // 90-degree arc (not 180°) for proper immersive experience
      const curvedScreenMesh = createCurvedScreen({
        radius: 1.3, // Slightly larger radius
        arcDegrees: 90, // 90-degree arc (ideal range: 60-90)
        width: 1.6, // Screen width (arc length) - reduced for proper aspect ratio
        aspectRatio: 16 / 9, // Default 16:9, will be updated when video loads
        widthSegments: 64, // High quality smooth curves
        heightSegments: 32, // High quality smooth curves
        position: new THREE.Vector3(0, 1.4, -2.0), // Slightly closer (2m in front)
        videoTexture: videoTexture,
      });
      
      screenRef.current = curvedScreenMesh;

      // Add to scene
      scene.add(portalGroup);
      scene.add(curvedScreenMesh);

      // Add ambient light (dimmed for premium feel)
      const ambientLight = new THREE.AmbientLight(0x404040, 0.3);
      scene.add(ambientLight);

      // Add directional light (reduced intensity to minimize reflections)
      const directionalLight = new THREE.DirectionalLight(0xffffff, 0.3); // Reduced from 0.6 to 0.3
      directionalLight.position.set(5, 5, 5);
      scene.add(directionalLight);

      // Enhanced portal glow with multiple point lights (only visible when outside portal)
      const portalLight1 = new THREE.PointLight(0x4a9eff, 1.2, 8);
      portalLight1.position.copy(portalGroup.position);
      scene.add(portalLight1);
      portalLight1Ref.current = portalLight1;
      
      const portalLight2 = new THREE.PointLight(0x6bb5ff, 0.8, 6);
      portalLight2.position.set(portalGroup.position.x, portalGroup.position.y, portalGroup.position.z - 0.3);
      scene.add(portalLight2);
      portalLight2Ref.current = portalLight2;

      // Remove backLight that was too close to screen - it was causing center glow
      // const backLight = new THREE.PointLight(0xaaccff, 0.8, 5); 
      // backLight.position.set(0, 1.4, -2.5); 
      // scene.add(backLight);

      // Reduced spotlight intensity and moved further back
      const backLight2 = new THREE.SpotLight(0xffffff, 0.2, 8, Math.PI / 4, 0.5); // Further reduced intensity
      backLight2.position.set(0, 3.0, -3.5); // Moved further back
      backLight2.target.position.set(0, 1.4, -2.1);
      scene.add(backLight2);
      scene.add(backLight2.target);
      

      scene.fog = new THREE.FogExp2(0x000000, 0.15); 

      const floorGeometry = new THREE.PlaneGeometry(20, 20);
      const floorMaterial = new THREE.MeshStandardMaterial({
        color: 0x1a1a1a,
        metalness: 0.1, // Reduced from 0.3 to minimize reflections
        roughness: 0.9, // Increased from 0.7 to make it more matte (less reflective)
        emissive: 0x000000,
      });

      const floor = new THREE.Mesh(floorGeometry, floorMaterial);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.5;
      floor.receiveShadow = true;
      scene.add(floor);

      const handleKeyDown = (e: KeyboardEvent) => {
        keysRef.current[e.key.toLowerCase()] = true;
      };

      const handleKeyUp = (e: KeyboardEvent) => {
        keysRef.current[e.key.toLowerCase()] = false;
      };

      const handleMouseMove = (e: MouseEvent) => {
        if (!isPointerLockedRef.current) return;
        
        const sensitivity = 0.002;
        eulerRef.current.setFromQuaternion(camera.quaternion);
        eulerRef.current.y -= e.movementX * sensitivity;
        eulerRef.current.x -= e.movementY * sensitivity;
        
        eulerRef.current.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, eulerRef.current.x));
        camera.quaternion.setFromEuler(eulerRef.current);
      };

      const handlePointerLockChange = () => {
        isPointerLockedRef.current = document.pointerLockElement === containerRef.current;
      };

      const handleClick = () => {
        if (!isPointerLockedRef.current && containerRef.current) {
          containerRef.current.requestPointerLock();
        }
      };

      //window event listener for the keydown the such the handleMouseMove and the handleP
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('pointerlockchange', handlePointerLockChange);
      document.addEventListener('pointerlockerror', handlePointerLockChange);
      containerRef.current?.addEventListener('click', handleClick);



      // Movement update loop
      const moveSpeed = 0.05;
      const updateMovement = () => {
        if (!worldRef.current) return;
        
        const keys = keysRef.current;
        const direction = new THREE.Vector3();
        
        if (keys['w']) direction.z -= 1;
        if (keys['s']) direction.z += 1;
        if (keys['a']) direction.x -= 1;
        if (keys['d']) direction.x += 1;
        
        if (direction.length() > 0) {
          direction.normalize();
          // Transform direction based on camera rotation (only Y rotation for horizontal movement)
          const cameraY = camera.rotation.y;
          const rotatedX = direction.x * Math.cos(cameraY) - direction.z * Math.sin(cameraY);
          const rotatedZ = direction.x * Math.sin(cameraY) + direction.z * Math.cos(cameraY);
          
          camera.position.x += rotatedX * moveSpeed;
          camera.position.z += rotatedZ * moveSpeed;
        }
      };

      const animate = () => {
        if (!worldRef.current) return;
        
        // Only update movement if not inside portal
        if (!hasEnteredPortalRef.current) {
          updateMovement();
          // Check portal proximity for auto-enter
          checkPortalInteraction();
        }
        
// animate the portal rotation can be checked if the portal is visible and the user
        if (portalGroup && !hasEnteredPortalRef.current) {
          portalGroup.rotation.z += 0.005;
        }
        
        // Update video texture
        if (videoTextureRef.current) {
          // For YouTube IFrame API, get time from player
          let currentTime = 0;
          if (youtubePlayerRef.current) {
            currentTime = youtubePlayerRef.current.getCurrentTime();
            
            // Try to update texture if we have access to video element
            const ytVideoElement = youtubePlayerRef.current.getVideoElement();
            if (ytVideoElement && ytVideoElement.readyState >= 2) {
              videoTextureRef.current.needsUpdate = true;
            }
          } else if (videoRef.current && videoRef.current.readyState >= 2) {
            videoTextureRef.current.needsUpdate = true;
            currentTime = videoRef.current.currentTime;
          }
          
          // Check for fact cards at current video time
          if (currentTime > 0) {
            const activeCard = getActiveFactCard(currentTime, factCardsRef.current);
            
            // Show new fact card if different from current
            if (activeCard && activeCard !== activeFactCardRef.current) {
              // Hide previous card if exists
              if (currentFactCardRef.current) {
                animateFactCardDisappear(currentFactCardRef.current, 300, () => {
                  if (currentFactCardRef.current && scene) {
                    scene.remove(currentFactCardRef.current);
                    currentFactCardRef.current.geometry.dispose();
                    if (currentFactCardRef.current.material instanceof THREE.Material) {
                      currentFactCardRef.current.material.dispose();
                    }
                    currentFactCardRef.current = null;
                  }
                });
              }
              
              // Create and show new fact card
              activeFactCardRef.current = activeCard;
              const cardPosition = activeCard.position 
                ? new THREE.Vector3(activeCard.position.x, activeCard.position.y, activeCard.position.z)
                : new THREE.Vector3(1.8, 1.4, -1.8); // Default position: to the right of screen
              
              const factCardMesh = createFactCardMesh({
                title: activeCard.title,
                content: activeCard.content,
                position: cardPosition,
              });
              
              currentFactCardRef.current = factCardMesh;
              scene.add(factCardMesh);
              animateFactCardAppear(factCardMesh);
              
              console.log(`📚 Showing fact card: ${activeCard.title} at ${currentTime.toFixed(1)}s`);
            }
            
            // Hide card if no longer active
            if (!activeCard && activeFactCardRef.current && currentFactCardRef.current) {
              animateFactCardDisappear(currentFactCardRef.current, 300, () => {
                if (currentFactCardRef.current && scene) {
                  scene.remove(currentFactCardRef.current);
                  currentFactCardRef.current.geometry.dispose();
                  if (currentFactCardRef.current.material instanceof THREE.Material) {
                    currentFactCardRef.current.material.dispose();
                  }
                  currentFactCardRef.current = null;
                  activeFactCardRef.current = null;
                }
              });
            }
            
            // Update fact card to face camera
            if (currentFactCardRef.current && camera) {
              currentFactCardRef.current.lookAt(camera.position);
            }
          }
        }
        
        animationFrameIdRef.current = requestAnimationFrame(animate);
      };
      animate();
      
      // Add event listeners for portal interaction
      window.addEventListener('click', handlePortalClick);
      window.addEventListener('keydown', handleExitKey);

      cleanupRef.current = () => {
        if (animationFrameIdRef.current !== null) {
          cancelAnimationFrame(animationFrameIdRef.current);
          animationFrameIdRef.current = null;
        }

        // Remove event listeners
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('click', handlePortalClick);
        window.removeEventListener('keydown', handleExitKey);
        // Remove unmute listeners if they exist
        if (handleUnmuteRef) {
          window.removeEventListener('click', handleUnmuteRef);
          window.removeEventListener('keydown', handleUnmuteRef);
          window.removeEventListener('mousedown', handleUnmuteRef);
          window.removeEventListener('touchstart', handleUnmuteRef);
        }
        document.removeEventListener('pointerlockchange', handlePointerLockChange);
        document.removeEventListener('pointerlockerror', handlePointerLockChange);
        containerRef.current?.removeEventListener('click', handleClick);
        
        document.exitPointerLock();
      
        if (videoRef.current) {
          videoRef.current.pause();
          videoRef.current.src = '';
          videoRef.current.load();
        }
        
        if (videoTextureRef.current) {
          videoTextureRef.current.dispose();
        }
        
        // Cleanup fact card
        if (currentFactCardRef.current) {
          scene.remove(currentFactCardRef.current);
          currentFactCardRef.current.geometry.dispose();
          if (currentFactCardRef.current.material instanceof THREE.Material) {
            currentFactCardRef.current.material.dispose();
          }
          currentFactCardRef.current = null;
        }
        
        scene.remove(portalGroup);
        if (screenRef.current) {
          scene.remove(screenRef.current);
          screenRef.current.geometry.dispose();
          if (screenRef.current.material instanceof THREE.Material) { 
            screenRef.current.material.dispose();
          }
        }
        portalGeometry.dispose();
        portalMaterial.dispose();
        portalMaterialsRef.current.forEach(mat => mat.dispose());
      
        if (worldRef.current) {
          worldRef.current.dispose?.();
          worldRef.current = null;
        }
      };
    });

    return () => {
      // Exit pointer lock on unmount
      document.exitPointerLock();
      
      // Ensure animation is stopped
      if (animationFrameIdRef.current !== null) {
        cancelAnimationFrame(animationFrameIdRef.current);
        animationFrameIdRef.current = null;
      }
      
      // Run cleanup function if it exists
      if (cleanupRef.current) {
        cleanupRef.current();
        cleanupRef.current = null;
      }
    };
  }, [youtubeUrl]);

  return (
    <div style={styles.container}>
      <div ref={containerRef} style={styles.scene} />
      <div style={styles.ui}>
        <button onClick={onExit} style={styles.exitButton}>
          Exit
        </button>
        <div style={styles.instructions}>
          <p>Click to lock pointer</p>
          <p>WASD: Move | Mouse: Look</p>
          {!hasEnteredPortal && (
            <p style={{ color: '#4a9eff', fontWeight: 'bold', marginTop: '0.5rem' }}>
              Walk toward the portal or click to enter
            </p>
          )}
          {hasEnteredPortal && (
            <p style={{ color: '#ff6b6b', fontWeight: 'bold', marginTop: '0.5rem' }}>
              Press E to exit portal
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  scene: {
    width: '100%',
    height: '100%',
    cursor: 'pointer',
  },
  ui: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    padding: '1rem',
    pointerEvents: 'none',
  },
  exitButton: {
    pointerEvents: 'auto',
    padding: '0.75rem 1.5rem',
    fontSize: '1rem',
    fontWeight: 'bold',
    color: 'white',
    background: 'rgba(0, 0, 0, 0.6)',
    border: '2px solid rgba(255, 255, 255, 0.3)',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'all 0.3s ease',
  },
  instructions: {
    pointerEvents: 'none',
    marginTop: '1rem',
    color: 'white',
    fontSize: '0.9rem',
    textShadow: '0 2px 4px rgba(0, 0, 0, 0.8)',
  },
};

export default PortalScene;

