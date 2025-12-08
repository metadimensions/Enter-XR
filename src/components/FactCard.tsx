import * as THREE from 'three';

export interface FactCardMeshOptions {
  title: string;
  content: string;
  position?: THREE.Vector3;
  width?: number;
  height?: number;
}

/**
 * Creates a Three.js mesh representing a fact card with text
 */
export function createFactCardMesh(options: FactCardMeshOptions): THREE.Mesh {
  const {
    title,
    content,
    position = new THREE.Vector3(0, 0, 0),
    width = 1.2,
    height = 0.8,
  } = options;

  // Create canvas for text rendering
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d')!;
  canvas.width = 1024;
  canvas.height = 512;

  // Set up text styling
  const padding = 40;
  const titleFontSize = 48;
  const contentFontSize = 36;
  const lineHeight = 50;
  const maxWidth = canvas.width - padding * 2;

  // Draw background with rounded corners effect
  context.fillStyle = 'rgba(20, 20, 30, 0.95)';
  context.fillRect(0, 0, canvas.width, canvas.height);

  // Draw border
  context.strokeStyle = '#4a9eff';
  context.lineWidth = 4;
  context.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

  // Draw title
  context.fillStyle = '#4a9eff';
  context.font = `bold ${titleFontSize}px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  context.textAlign = 'left';
  context.textBaseline = 'top';
  context.fillText(title, padding, padding);

  // Draw content (with word wrapping)
  context.fillStyle = '#ffffff';
  context.font = `${contentFontSize}px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;
  
  const words = content.split(' ');
  let line = '';
  let y = padding + titleFontSize + 30;
  
  for (let i = 0; i < words.length; i++) {
    const testLine = line + words[i] + ' ';
    const metrics = context.measureText(testLine);
    
    if (metrics.width > maxWidth && i > 0) {
      context.fillText(line, padding, y);
      line = words[i] + ' ';
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  context.fillText(line, padding, y);

  // Create texture from canvas
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  // Create material
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    emissive: 0x000000,
    emissiveIntensity: 0.2,
  });

  // Create geometry
  const geometry = new THREE.PlaneGeometry(width, height);

  // Create mesh
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  
  // Face camera by default
  mesh.lookAt(0, 1.6, 0);

  return mesh;
}

/**
 * Animate fact card appearance
 */
export function animateFactCardAppear(
  mesh: THREE.Mesh,
  duration: number = 1000
): void {
  const material = mesh.material as THREE.MeshStandardMaterial;
  const startTime = Date.now();
  const startOpacity = 0;
  const targetOpacity = 1;
  const startScale = 0.8;
  const targetScale = 1;

  mesh.scale.setScalar(startScale);

  const animate = () => {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(elapsed / duration, 1);
    
    // Ease-out animation
    const easeProgress = 1 - Math.pow(1 - progress, 3);
    
    material.opacity = startOpacity + (targetOpacity - startOpacity) * easeProgress;
    const currentScale = startScale + (targetScale - startScale) * easeProgress;
    mesh.scale.setScalar(currentScale);
    
    if (progress < 1) {
      requestAnimationFrame(animate);
    }
  };
  
  animate();
}

/**
 * Animate fact card disappearance
 */
export function animateFactCardDisappear(
  mesh: THREE.Mesh,
  duration: number = 1000,
  onComplete?: () => void
): void {
  const material = mesh.material as THREE.MeshStandardMaterial;
  const startTime = Date.now();
  const startOpacity = material.opacity;
  const targetOpacity = 0;
  const startScale = mesh.scale.x;
  const targetScale = 0.8;

  const animate = () => {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(elapsed / duration, 1);
    
    // Ease-in animation
    const easeProgress = Math.pow(progress, 2);
    
    material.opacity = startOpacity + (targetOpacity - startOpacity) * easeProgress;
    const currentScale = startScale + (targetScale - startScale) * easeProgress;
    mesh.scale.setScalar(currentScale);
    
    if (progress < 1) {
      requestAnimationFrame(animate);
    } else {
      if (onComplete) onComplete();
    }
  };
  
  animate();
}

