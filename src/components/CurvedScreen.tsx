import * as THREE from 'three';

export interface CurvedScreenOptions {
  radius?: number;
  arcDegrees?: number;
  height?: number;
  width?: number; 
  aspectRatio?: number; 
  widthSegments?: number;
  heightSegments?: number;
  position?: THREE.Vector3;
  rotation?: THREE.Euler;
  videoTexture?: THREE.VideoTexture;
  material?: THREE.Material;
}

export interface FlatScreenOptions {
  width?: number;
  height?: number;
  position?: THREE.Vector3;
  rotation?: THREE.Euler;
  material?: THREE.Material;
}

export function createFlatScreen(options: FlatScreenOptions = {}): THREE.Mesh {
  const {
    width = 1.6,
    height = 0.9,
    position = new THREE.Vector3(0, 1.4, -2.0),
    rotation,
    material,
  } = options;

  const geometry = new THREE.PlaneGeometry(width, height);
  
  let screenMaterial: THREE.Material;
  
  if (material) {
    screenMaterial = material;
  } else {
    screenMaterial = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
  }

  const mesh = new THREE.Mesh(geometry, screenMaterial);
  mesh.position.copy(position);
  
  if (rotation) {
    mesh.rotation.copy(rotation);
  }

  return mesh;
}

export function createCurvedScreen(options: CurvedScreenOptions = {}): THREE.Mesh {
  const {
    radius = 1.3, 
    arcDegrees = 90,
    width = 1.6, 
    aspectRatio = 16 / 9, 
    height, 
    widthSegments = 64, 
    heightSegments = 32, 
    position = new THREE.Vector3(0, 1.4, -2.1),
    rotation,
    videoTexture,
    material,
  } = options;


  const screenHeight = height !== undefined ? height : width * (9 / 16);


  const thetaLength = (arcDegrees * Math.PI) / 180; 

  const geometry = new THREE.CylinderGeometry(
    radius,       
    radius,       
    screenHeight, 
    widthSegments, 
    1,             
    true,         
    -thetaLength / 2, 
    thetaLength    
  );
  let screenMaterial: THREE.Material;
  
  if (material) {
    screenMaterial = material;
  } else if (videoTexture) {
    videoTexture.flipY = false;
    screenMaterial = new THREE.MeshStandardMaterial({
      map: videoTexture,
      side: THREE.DoubleSide,
      metalness: 0.1,
      roughness: 0.2, 
      emissive: 0x000000,
      emissiveIntensity: 0.1, 
    });
    
  } else {
    screenMaterial = new THREE.MeshStandardMaterial({
      color: 0x00aaff, 
      emissive: 0x0044aa, 
      emissiveIntensity: 1.0,
      side: THREE.DoubleSide,
      metalness: 0.1,
      roughness: 0.3,
    });
  }


  const mesh = new THREE.Mesh(geometry, screenMaterial);
  
  mesh.position.copy(position);
  

  if (rotation) {
    mesh.rotation.copy(rotation);
  } else {
    mesh.rotation.y = Math.PI;
     mesh.rotation.z = Math.PI;
  }

  return mesh;
}

export default createCurvedScreen;
