import * as THREE from 'three';

export interface YouTubeIframe3DObject {
  object3D: THREE.Object3D;
  iframe: HTMLIFrameElement;
  dispose: () => void;
}

export function createYouTubeIframe3D(
  videoId: string,
  width: number = 1.6,
  height: number = 0.9,
  position: THREE.Vector3 = new THREE.Vector3(0, 1.4, -2.0)
): YouTubeIframe3DObject {
  const iframe = document.createElement('iframe');
  iframe.src = `https://www.youtube.com/embed/${videoId}?autoplay=1&controls=0&mute=1&loop=1&playlist=${videoId}&playsinline=1&enablejsapi=1&origin=${window.location.origin}`;
  iframe.width = '1280';
  iframe.height = '720';
  iframe.style.border = 'none';
  iframe.allow = 'autoplay; encrypted-media';
  iframe.setAttribute('allowfullscreen', 'true');
  
  const container = document.createElement('div');
  container.style.width = `${width * 100}px`;
  container.style.height = `${height * 100}px`;
  container.style.overflow = 'hidden';
  container.appendChild(iframe);
  
  const object3D = new THREE.Object3D();
  object3D.position.copy(position);
  
  (object3D as any).userData = {
    css3dElement: container,
    iframe: iframe,
    width: width,
    height: height,
  };
  
  return {
    object3D: object3D,
    iframe: iframe,
    dispose: () => {
      if (container.parentNode) {
        container.parentNode.removeChild(container);
      }
    },
  };
}

export function createYouTubeIframePlane(
  videoId: string,
  width: number = 1.6,
  height: number = 0.9,
  position: THREE.Vector3 = new THREE.Vector3(0, 1.4, -2.0)
): THREE.Mesh {
  const iframe = document.createElement('iframe');
  iframe.src = `https://www.youtube.com/embed/${videoId}?autoplay=1&controls=0&mute=1&loop=1&playlist=${videoId}`;
  iframe.width = '1280';
  iframe.height = '720';
  iframe.style.border = 'none';
  
  const geometry = new THREE.PlaneGeometry(width, height);
  const material = new THREE.MeshBasicMaterial({
    color: 0x000000,
    side: THREE.DoubleSide,
  });
  
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  
  (mesh as any).userData.iframe = iframe;
  
  return mesh;
}
