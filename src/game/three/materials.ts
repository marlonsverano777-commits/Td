import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

export function createEnvironmentTexture(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const rt = pmrem.fromScene(envScene, 0.04);
  envScene.dispose();
  pmrem.dispose();
  return rt.texture;
}

export interface SharedThreeAssets {
  geo: {
    box1: THREE.BoxGeometry;
    sphere1: THREE.SphereGeometry;
    cyl1: THREE.CylinderGeometry;
    cone1: THREE.ConeGeometry;
    torus1: THREE.TorusGeometry;
    octa1: THREE.OctahedronGeometry;
    icosa1: THREE.IcosahedronGeometry;
    capsule1: THREE.CapsuleGeometry;
    ringThin: THREE.RingGeometry;
    disc1: THREE.CircleGeometry;
  };
  mat: {
    turfMeadow: THREE.MeshStandardMaterial;
    turfCavern: THREE.MeshStandardMaterial;
    pathMeadow: THREE.MeshStandardMaterial;
    pathCavern: THREE.MeshStandardMaterial;
    wood: THREE.MeshStandardMaterial;
    darkWood: THREE.MeshStandardMaterial;
    soil: THREE.MeshStandardMaterial;
    stone: THREE.MeshStandardMaterial;
    whiteFence: THREE.MeshStandardMaterial;
    goldTrim: THREE.MeshStandardMaterial;
    crystalTrim: THREE.MeshStandardMaterial;
    p1BaseRing: THREE.MeshBasicMaterial;
    p2BaseRing: THREE.MeshBasicMaterial;
    shadowDisc: THREE.MeshBasicMaterial;
    wingTranslucent: THREE.MeshStandardMaterial;
    glassDome: THREE.MeshStandardMaterial;
    validRing: THREE.MeshBasicMaterial;
    invalidRing: THREE.MeshBasicMaterial;
    rangeFill: THREE.MeshBasicMaterial;
    rangeBorder: THREE.MeshBasicMaterial;
    fertileGlow: THREE.MeshBasicMaterial;
    sonarRing: THREE.MeshBasicMaterial;
  };
  dispose: () => void;
}

function makeMeadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7ED957';
  ctx.fillRect(0, 0, 256, 256);
  // Subtle stylized lawn checkerboard + soft clover dots
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      if (((x + y) / 32) % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(x, y, 32, 32);
      }
    }
  }
  for (let i = 0; i < 110; i++) {
    const px = ((i * 73) % 248) + 4;
    const py = ((i * 139) % 248) + 4;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(254, 240, 138, 0.28)' : 'rgba(16, 185, 129, 0.25)';
    ctx.beginPath();
    ctx.arc(px, py, 2 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCavernTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#33416E';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      if (((x + y) / 32) % 2 === 0) {
        ctx.fillStyle = 'rgba(124, 58, 237, 0.11)';
        ctx.fillRect(x, y, 32, 32);
      }
    }
  }
  for (let i = 0; i < 80; i++) {
    const px = ((i * 97) % 244) + 6;
    const py = ((i * 151) % 244) + 6;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(192, 132, 252, 0.2)';
    ctx.beginPath();
    ctx.arc(px, py, 2 + (i % 2), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePathTexture(isCavern: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = isCavern ? '#4C3D7A' : '#E7C68D';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 30; i++) {
    const px = (i * 37) % 120;
    const py = (i * 61) % 120;
    ctx.fillStyle = isCavern ? 'rgba(167, 139, 250, 0.25)' : 'rgba(180, 130, 70, 0.22)';
    ctx.beginPath();
    ctx.arc(px + 4, py + 4, 4 + (i % 5), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSharedThreeAssets(isSoftwareGl: boolean): SharedThreeAssets {
  const meadowTex = makeMeadowTexture();
  const cavernTex = makeCavernTexture();
  const pathMeadowTex = makePathTexture(false);
  const pathCavernTex = makePathTexture(true);

  const geo = {
    box1: new THREE.BoxGeometry(1, 1, 1),
    sphere1: new THREE.SphereGeometry(1, 16, 12),
    cyl1: new THREE.CylinderGeometry(1, 1, 1, 14),
    cone1: new THREE.ConeGeometry(1, 1, 12),
    torus1: new THREE.TorusGeometry(1, 0.22, 10, 22),
    octa1: new THREE.OctahedronGeometry(1, 0),
    icosa1: new THREE.IcosahedronGeometry(1, 0),
    capsule1: new THREE.CapsuleGeometry(0.5, 0.8, 6, 10),
    ringThin: new THREE.RingGeometry(0.84, 1.0, 32),
    disc1: new THREE.CircleGeometry(1, 24),
  };

  const mat = {
    turfMeadow: new THREE.MeshStandardMaterial({
      map: meadowTex,
      roughness: 0.88,
      metalness: 0.02,
    }),
    turfCavern: new THREE.MeshStandardMaterial({
      map: cavernTex,
      roughness: 0.84,
      metalness: 0.08,
    }),
    pathMeadow: new THREE.MeshStandardMaterial({
      map: pathMeadowTex,
      roughness: 0.92,
      metalness: 0.02,
    }),
    pathCavern: new THREE.MeshStandardMaterial({
      map: pathCavernTex,
      roughness: 0.78,
      metalness: 0.14,
    }),
    wood: new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.85, metalness: 0.05 }),
    darkWood: new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.88, metalness: 0.04 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x8b5e34, roughness: 0.95, metalness: 0 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75, metalness: 0.08 }),
    whiteFence: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.05 }),
    goldTrim: new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.65,
    }),
    crystalTrim: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.3,
    }),
    p1BaseRing: new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide }),
    p2BaseRing: new THREE.MeshBasicMaterial({ color: 0xe11d48, side: THREE.DoubleSide }),
    shadowDisc: new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    wingTranslucent: new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.78,
      roughness: 0.2,
      side: THREE.DoubleSide,
    }),
    glassDome: isSoftwareGl
      ? new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.55,
          roughness: 0.15,
          metalness: 0.1,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xe0f2fe,
          transparent: true,
          opacity: 0.5,
          roughness: 0.12,
          metalness: 0.05,
          clearcoat: 0.9,
        }),
    validRing: new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    invalidRing: new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    rangeFill: new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    rangeBorder: new THREE.MeshBasicMaterial({
      color: 0x0284c7,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    fertileGlow: new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    sonarRing: new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  };

  const dispose = () => {
    meadowTex.dispose();
    cavernTex.dispose();
    pathMeadowTex.dispose();
    pathCavernTex.dispose();
    Object.values(geo).forEach((g) => g.dispose());
    Object.values(mat).forEach((m) => m.dispose());
  };

  return { geo, mat, dispose };
}
