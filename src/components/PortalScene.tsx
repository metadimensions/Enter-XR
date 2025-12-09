import React, { useEffect, useRef } from 'react';
import {
  World,
  SessionMode,
  AssetManifest,
  VisibilityState,
} from '@iwsdk/core';
import * as THREE from 'three';
import createCurvedScreen, { createFlatScreen } from './CurvedScreen';
import { parseVideoUrl, getVimeoVideoUrl, createVideoElement } from '../utils/youtubeVideo';
import { FactCard, generateFactCards, getActiveFactCard, prefetchFactCards, DEFAULT_FACT_CARDS } from '../utils/factCards';
import { createFactCardMesh, animateFactCardAppear, animateFactCardDisappear } from './FactCard';
import { VRYouTubePlayer } from '../utils/vrYouTubePlayer';

interface PortalSceneProps {
  youtubeUrl: string;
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
  
  const keysRef = useRef<{ [key: string]: boolean }>({});
  const isPointerLockedRef = useRef(false);
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'XYZ'));
  
  const [hasEnteredPortal, setHasEnteredPortal] = React.useState(false);
  const hasEnteredPortalRef = useRef(false);
  const isAnimatingRef = useRef(false);
  const originalCameraPositionRef = useRef<THREE.Vector3 | null>(null);
  const originalCameraRotationRef = useRef<THREE.Euler | null>(null);
  const portalMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  
  const factCardsRef = useRef<FactCard[]>([]);
  const currentFactCardRef = useRef<THREE.Mesh | null>(null);
  const activeFactCardRef = useRef<FactCard | null>(null);
  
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

      world.visibilityState.subscribe((visibilityState: VisibilityState) => {
        const isXR = visibilityState !== VisibilityState.NonImmersive;
        if (youtubePlayerRef.current) {
          youtubePlayerRef.current.setXRMode(isXR);
        }
      });
     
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
      
      portalMaterialsRef.current = [portalMaterial, innerRingMaterial, outerRingMaterial];

      portalGroup.position.set(0, 1.6, -1);
      portalGroup.rotateY(Math.PI);
      
      originalCameraPositionRef.current = camera.position.clone();
      originalCameraRotationRef.current = camera.rotation.clone();
      
      const enterPortal = () => {
        if (isAnimatingRef.current || hasEnteredPortalRef.current) return;
        isAnimatingRef.current = true;
        
        const startTime = Date.now();
        const duration = 2000;
        const startScale = portalGroup.scale.x;
        const targetScale = 5.0;
        const startOpacity = 1.0;
        const targetOpacity = 0.0;
        
        const startCamPos = camera.position.clone();
        const targetCamPos = new THREE.Vector3(0, 1.4, -2.0);
        const startCamRot = camera.rotation.clone();
        const targetCamRot = new THREE.Euler(0, 0, 0);
        
        const animate = () => {
          const elapsed = Date.now() - startTime;
          const progress = Math.min(elapsed / duration, 1.0);
          
          const easeProgress = progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;
          
          const currentScale = startScale + (targetScale - startScale) * easeProgress;
          portalGroup.scale.setScalar(currentScale);
          
          const currentOpacity = startOpacity + (targetOpacity - startOpacity) * easeProgress;
          portalMaterialsRef.current.forEach(material => {
            material.opacity = currentOpacity;
          });
          
          camera.position.lerpVectors(startCamPos, targetCamPos, easeProgress);
          
          camera.rotation.x = startCamRot.x + (targetCamRot.x - startCamRot.x) * easeProgress;
          camera.rotation.y = startCamRot.y + (targetCamRot.y - startCamRot.y) * easeProgress;
          camera.rotation.z = startCamRot.z + (targetCamRot.z - startCamRot.z) * easeProgress;
          
          if (progress < 1.0) {
            requestAnimationFrame(animate);
          } else {
            hasEnteredPortalRef.current = true;
            setHasEnteredPortal(true);
            isAnimatingRef.current = false;
            if (portalLight1Ref.current) portalLight1Ref.current.intensity = 0;
            if (portalLight2Ref.current) portalLight2Ref.current.intensity = 0;
            if (youtubePlayerRef.current) {
              youtubePlayerRef.current.setImmersiveMode(true);
            }
          }
        };
        
        animate();
      };
      
      const exitPortal = () => {
        if (isAnimatingRef.current || !hasEnteredPortalRef.current) return;
        isAnimatingRef.current = true;
        
        const startTime = Date.now();
        const duration = 2000;
        const startScale = portalGroup.scale.x;
        const targetScale = 1.0;
        const startOpacity = 0.0;
        const targetOpacity = 1.0;
        
        const startCamPos = camera.position.clone();
        const targetCamPos = originalCameraPositionRef.current || new THREE.Vector3(0, 1.6, 3);
        const startCamRot = camera.rotation.clone();
        const targetCamRot = originalCameraRotationRef.current || new THREE.Euler(0, 0, 0);
        
        const animate = () => {
          const elapsed = Date.now() - startTime;
          const progress = Math.min(elapsed / duration, 1.0);
          
          const easeProgress = progress < 0.5
            ? 2 * progress * progress
            : 1 - Math.pow(-2 * progress + 2, 2) / 2;
          
          const currentScale = startScale + (targetScale - startScale) * easeProgress;
          portalGroup.scale.setScalar(currentScale);
          
          const currentOpacity = startOpacity + (targetOpacity - startOpacity) * easeProgress;
          portalMaterialsRef.current.forEach(material => {
            material.opacity = currentOpacity;
          });
          
          camera.position.lerpVectors(startCamPos, targetCamPos, easeProgress);
          
          camera.rotation.x = startCamRot.x + (targetCamRot.x - startCamRot.x) * easeProgress;
          camera.rotation.y = startCamRot.y + (targetCamRot.y - startCamRot.y) * easeProgress;
          camera.rotation.z = startCamRot.z + (targetCamRot.z - targetCamRot.z) * easeProgress;
          
          if (progress < 1.0) {
            requestAnimationFrame(animate);
          } else {
            hasEnteredPortalRef.current = false;
            setHasEnteredPortal(false);
            isAnimatingRef.current = false;
            if (portalLight1Ref.current) portalLight1Ref.current.intensity = 1.2;
            if (portalLight2Ref.current) portalLight2Ref.current.intensity = 0.8;
            if (youtubePlayerRef.current) {
              youtubePlayerRef.current.setImmersiveMode(false);
            }
          }
        };
        
        animate();
      };
      
      const checkPortalInteraction = () => {
        if (!portalGroup || !camera) return;
        
        const portalPosition = portalGroup.position;
        const cameraPosition = camera.position;
        const distance = cameraPosition.distanceTo(portalPosition);
        
        if (distance < 1.5 && !hasEnteredPortalRef.current && !isAnimatingRef.current) {
          enterPortal();
        }
      };
      
      const handlePortalClick = (event: MouseEvent) => {
        if (isAnimatingRef.current) return;
        
        if (!hasEnteredPortalRef.current) {
          enterPortal();
        }
      };
      
      const handleExitKey = (e: KeyboardEvent) => {
        if (e.key.toLowerCase() === 'e' && hasEnteredPortalRef.current && !isAnimatingRef.current) {
          exitPortal();
        }
      };
      
      window.addEventListener('click', handlePortalClick);
      window.addEventListener('keydown', handleExitKey);

      let videoTexture: THREE.VideoTexture | undefined;
      let handleUnmuteRef: (() => void) | null = null;
      
      if (youtubeUrl) {
        const videoInfo = parseVideoUrl(youtubeUrl);
        
        factCardsRef.current = DEFAULT_FACT_CARDS;
        
        const videoIdToFetch = videoInfo?.videoId || undefined;
        generateFactCards(youtubeUrl, videoIdToFetch)
          .then((cards) => {
            factCardsRef.current = cards;
          })
          .catch((err) => {
          });
        
        if (videoInfo) {
          const video = document.createElement('video');
          video.crossOrigin = 'anonymous';
          video.loop = true;
          video.muted = true;
          video.playsInline = true;
          video.setAttribute('playsinline', 'true');
          
          const unmuteVideo = () => {
            if (video.muted) {
              video.muted = false;
            }
          };
          
          const handleUnmute = () => {
            unmuteVideo();
            window.removeEventListener('click', handleUnmute);
            window.removeEventListener('keydown', handleUnmute);
            window.removeEventListener('mousedown', handleUnmute);
            window.removeEventListener('touchstart', handleUnmute);
            handleUnmuteRef = null;
          };
          
          handleUnmuteRef = handleUnmute;
          window.addEventListener('click', handleUnmute);
          window.addEventListener('keydown', handleUnmute);
          window.addEventListener('mousedown', handleUnmute);
          window.addEventListener('touchstart', handleUnmute);
          
          if (videoInfo.service === 'direct' && videoInfo.directUrl) {
            video.src = videoInfo.directUrl;
            
          } else if (videoInfo.service === 'vimeo' && videoInfo.videoId) {
            getVimeoVideoUrl(videoInfo.videoId)
              .then((videoUrl) => {
                if (videoUrl) {
                  video.src = videoUrl;
                  video.load();
                  video.play().catch((err) => {
                  });
                }
              })
              .catch((err) => {
              });
            
          } else if (videoInfo.service === 'youtube' && videoInfo.videoId) {
            const screenPosition = new THREE.Vector3(0, 1.4, -2.0);
            
            const youtubePlayer = new VRYouTubePlayer(scene, camera);
            youtubePlayerRef.current = youtubePlayer;
            
            youtubePlayer.loadVideo(videoInfo.videoId, screenPosition)
              .then(() => {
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
              })
              .catch((err) => {
              });
            
            videoRef.current = video;
          }
          
          const texture = new THREE.VideoTexture(video);
          texture.minFilter = THREE.LinearFilter;
          texture.magFilter = THREE.LinearFilter;
          texture.format = THREE.RGBAFormat;
          texture.flipY = false;
          
          videoTextureRef.current = texture;
          videoRef.current = video;
          
          const updateVideoAspectRatio = () => {
            if (video.videoWidth && video.videoHeight && screenRef.current) {
              const aspect = video.videoWidth / video.videoHeight;
              
              const baseWidth = 1.6; 
              const targetHeight = baseWidth / aspect; 
              const defaultHeight = 1.6 * (9 / 16); 
              const scaleY = targetHeight / defaultHeight;
              
              screenRef.current.scale.set(1, scaleY, 1);
            }
          };

          
          if (videoInfo.service === 'direct') {
            video.addEventListener('loadedmetadata', () => {
              updateVideoAspectRatio();
            });
            
            video.addEventListener('loadeddata', () => {
              updateVideoAspectRatio();
              video.play().then(() => {
              }).catch((err) => {
              });
            });
            
            video.addEventListener('error', (e) => {
            });
          } else {
            video.addEventListener('loadedmetadata', updateVideoAspectRatio);
            video.addEventListener('loadeddata', updateVideoAspectRatio);
          }
          
          videoTexture = texture;
        }
      }

      const isYouTubeVideo = youtubeUrl && parseVideoUrl(youtubeUrl)?.service === 'youtube';
      
      let screenMesh: THREE.Mesh;
      
      if (isYouTubeVideo) {
        screenMesh = createFlatScreen({
          width: 1.6,
          height: 0.9,
          position: new THREE.Vector3(0, 1.4, -2.0),
        });
      } else {
        screenMesh = createCurvedScreen({
          radius: 1.3,
          arcDegrees: 90,
          width: 1.6,
          aspectRatio: 16 / 9,
          widthSegments: 64,
          heightSegments: 32,
          position: new THREE.Vector3(0, 1.4, -2.0),
          videoTexture: videoTexture,
        });
      }
      
      screenRef.current = screenMesh;

      scene.add(portalGroup);
      scene.add(screenMesh);

      const ambientLight = new THREE.AmbientLight(0x404040, 0.3);
      scene.add(ambientLight);

      const directionalLight = new THREE.DirectionalLight(0xffffff, 0.3);
      directionalLight.position.set(5, 5, 5);
      scene.add(directionalLight);

      const portalLight1 = new THREE.PointLight(0x4a9eff, 1.2, 8);
      portalLight1.position.copy(portalGroup.position);
      scene.add(portalLight1);
      portalLight1Ref.current = portalLight1;
      
      const portalLight2 = new THREE.PointLight(0x6bb5ff, 0.8, 6);
      portalLight2.position.set(portalGroup.position.x, portalGroup.position.y, portalGroup.position.z - 0.3);
      scene.add(portalLight2);
      portalLight2Ref.current = portalLight2;

      const backLight2 = new THREE.SpotLight(0xffffff, 0.2, 8, Math.PI / 4, 0.5);
      backLight2.position.set(0, 3.0, -3.5);
      backLight2.target.position.set(0, 1.4, -2.1);
      scene.add(backLight2);
      scene.add(backLight2.target);
      

      scene.fog = new THREE.FogExp2(0x000000, 0.15); 

      const floorGeometry = new THREE.PlaneGeometry(20, 20);
      const floorMaterial = new THREE.MeshStandardMaterial({
        color: 0x1a1a1a,
        metalness: 0.1,
        roughness: 0.9,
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

      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
      window.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('pointerlockchange', handlePointerLockChange);
      document.addEventListener('pointerlockerror', handlePointerLockChange);
      containerRef.current?.addEventListener('click', handleClick);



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
          const cameraY = camera.rotation.y;
          const rotatedX = direction.x * Math.cos(cameraY) - direction.z * Math.sin(cameraY);
          const rotatedZ = direction.x * Math.sin(cameraY) + direction.z * Math.cos(cameraY);
          
          camera.position.x += rotatedX * moveSpeed;
          camera.position.z += rotatedZ * moveSpeed;
        }
      };

      const animate = () => {
        if (!worldRef.current) return;
        
        if (youtubePlayerRef.current) {
          youtubePlayerRef.current.render();
        }
        
        if (!hasEnteredPortalRef.current) {
          updateMovement();
          checkPortalInteraction();
        }
        
        if (portalGroup && !hasEnteredPortalRef.current) {
          portalGroup.rotation.z += 0.005;
        }
        
        if (videoTextureRef.current && videoRef.current && videoRef.current.readyState >= 2) {
          videoTextureRef.current.needsUpdate = true;
        }
        
        let currentTime = 0;
        if (youtubePlayerRef.current) {
          currentTime = youtubePlayerRef.current.getCurrentTime();
        } else if (videoRef.current && videoRef.current.readyState >= 2) {
          currentTime = videoRef.current.currentTime;
        }
        
        if (currentTime > 0 && factCardsRef.current.length > 0) {
          const activeCard = getActiveFactCard(currentTime, factCardsRef.current);
          
          if (activeCard && activeCard !== activeFactCardRef.current) {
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
            
            activeFactCardRef.current = activeCard;
            const cardPosition = activeCard.position 
              ? new THREE.Vector3(activeCard.position.x, activeCard.position.y, activeCard.position.z)
              : new THREE.Vector3(1.8, 1.4, -1.8);
            
            const factCardMesh = createFactCardMesh({
              title: activeCard.title,
              content: activeCard.content,
              position: cardPosition,
            });
            
            currentFactCardRef.current = factCardMesh;
            scene.add(factCardMesh);
            animateFactCardAppear(factCardMesh);
          }
          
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
          
          if (currentFactCardRef.current && camera) {
            currentFactCardRef.current.lookAt(camera.position);
          }
        }
        
        animationFrameIdRef.current = requestAnimationFrame(animate);
      };
      animate();
      
      window.addEventListener('click', handlePortalClick);
      window.addEventListener('keydown', handleExitKey);

      cleanupRef.current = () => {
        if (animationFrameIdRef.current !== null) {
          cancelAnimationFrame(animationFrameIdRef.current);
          animationFrameIdRef.current = null;
        }

        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('click', handlePortalClick);
        window.removeEventListener('keydown', handleExitKey);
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
      
        if (youtubePlayerRef.current) {
          const interval = (youtubePlayerRef.current as any).positionInterval;
          if (interval) {
            clearInterval(interval);
          }
          youtubePlayerRef.current.dispose();
          youtubePlayerRef.current = null;
        }
        
        if (worldRef.current) {
          worldRef.current.dispose?.();
          worldRef.current = null;
        }
      };
    });

    return () => {
      document.exitPointerLock();
      
      if (animationFrameIdRef.current !== null) {
        cancelAnimationFrame(animationFrameIdRef.current);
        animationFrameIdRef.current = null;
      }
      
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
