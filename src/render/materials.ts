import * as THREE from 'three';

export interface ProductLook {
  frameEnvIntensity: number;
  frameClearcoat: number;
  frameRoughnessMin: number;
  lensEnvIntensity: number;
}

export const DEFAULT_LOOK: ProductLook = {
  frameEnvIntensity: 0.25,
  frameClearcoat: 0.35,
  frameRoughnessMin: 0.3,
  lensEnvIntensity: 0.15,
};

export function tuneProductMaterials(raiz: THREE.Object3D, envMap: THREE.Texture | null, look: ProductLook = DEFAULT_LOOK): void {
  raiz.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const materiais = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of materiais) {
      if (!(m instanceof THREE.MeshStandardMaterial)) continue;
      m.envMap = envMap;
      const lente = m.opacity < 1 || m.name.includes('lente');
      if (lente) {
        m.envMapIntensity = look.lensEnvIntensity;
      } else {
        m.envMapIntensity = look.frameEnvIntensity;
        m.roughness = Math.max(m.roughness, look.frameRoughnessMin);
        if (m instanceof THREE.MeshPhysicalMaterial) {
          m.clearcoat = Math.min(m.clearcoat, look.frameClearcoat);
        }
      }
      m.needsUpdate = true;
    }
  });
}
