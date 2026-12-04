import type {
  PerfPresetId,
  PerformanceSettings,
  RtsModelLod,
  ShaderQuality,
  SimScalingMode,
  VramTier,
} from '../sim/types';

export interface HardwareProbeInput {
  rendererString: string;
  maxTextureSize: number;
  hasWebGL2: boolean;
  deviceMemoryGb: number;
  hardwareConcurrency: number;
  devicePixelRatio: number;
  viewportWidth: number;
  viewportHeight: number;
  isTouchDevice: boolean;
}

export interface HardwareProfile {
  gpuLabel: string;
  tier: 'potato' | 'low' | 'mid' | 'high';
  recommendedPreset: PerfPresetId;
  recommendAndroidMode: boolean;
  isSoftwareGl: boolean;
  isMobileGpu: boolean;
  isLegacyGpu: boolean;
  maxTextureSize: number;
  hasWebGL2: boolean;
  summaryReason: string;
}

export interface ResolvedRenderBudgets {
  effectivePreset: PerfPresetId;
  vramTier: VramTier;
  shaderQuality: ShaderQuality;
  rtsModelLod: RtsModelLod;
  simScaling: SimScalingMode;
  pixelRatio: number;
  gsTerrainW: number;
  gsTerrainH: number;
  gsOverlayW: number;
  gsOverlayH: number;
  gsBumpEnabled: boolean;
  gsPmremEnabled: boolean;
  gsGlobeSegW: number;
  gsGlobeSegH: number;
  gsAnisotropy: number;
  gsMaxDetailed3dUnits: number;
  rtsGroundW: number;
  rtsGroundH: number;
  rtsMaxTrees: number;
  rtsMaxGrass: number;
  rtsMaxRocks: number;
  rtsMaxCloudPuffs: number;
  rtsShadowsEnabled: boolean;
  rtsShadowMapSize: number;
  rtsBloomEnabled: boolean;
  rtsPmremEnabled: boolean;
  rtsDprCap: number;
  rtsMaxProjectiles: number;
  rtsMaxParticles: number;
}

export interface VramEstimateBreakdown {
  gsTerrainMb: number;
  gsOverlayMb: number;
  rtsTerrainMb: number;
  iblAndShadowsMb: number;
  totalEstimatedMb: number;
}

export const OPTIMIZATION_PRESETS: Record<PerfPresetId, PerformanceSettings> = {
  potato: {
    preset: 'potato',
    resolutionScale: 0.6,
    unitLodHeight: 16,
    showBorderGlow: false,
    showWaterGrid: false,
    showDayNight: false,
    showClouds: false,
    showMapFlags: false,
    showCurvedLabels: false,
    edgeScrollEnabled: true,
    overlayThrottleMs: 260,
    maxFps: 30,
    vramTier: 'minimal',
    shaderQuality: 'fast_lambert',
    rtsModelLod: 'ultra_low',
    simScaling: 'turbo',
    shadowsEnabled: false,
    bloomEnabled: false,
    instancingEnabled: true,
  },
  super_fps: {
    preset: 'super_fps',
    resolutionScale: 0.72,
    unitLodHeight: 28,
    showBorderGlow: false,
    showWaterGrid: false,
    showDayNight: true,
    showClouds: false,
    showMapFlags: false,
    showCurvedLabels: false,
    edgeScrollEnabled: true,
    overlayThrottleMs: 120,
    maxFps: 60,
    vramTier: 'low',
    shaderQuality: 'fast_lambert',
    rtsModelLod: 'low',
    simScaling: 'auto',
    shadowsEnabled: false,
    bloomEnabled: false,
    instancingEnabled: true,
  },
  balanced: {
    preset: 'balanced',
    resolutionScale: 0.9,
    unitLodHeight: 54,
    showBorderGlow: true,
    showWaterGrid: true,
    showDayNight: true,
    showClouds: true,
    showMapFlags: false,
    showCurvedLabels: true,
    edgeScrollEnabled: true,
    overlayThrottleMs: 65,
    maxFps: 60,
    vramTier: 'standard',
    shaderQuality: 'pbr',
    rtsModelLod: 'standard',
    simScaling: 'auto',
    shadowsEnabled: true,
    bloomEnabled: false,
    instancingEnabled: true,
  },
  ultra: {
    preset: 'ultra',
    resolutionScale: 1.0,
    unitLodHeight: 92,
    showBorderGlow: true,
    showWaterGrid: true,
    showDayNight: true,
    showClouds: true,
    showMapFlags: false,
    showCurvedLabels: true,
    edgeScrollEnabled: true,
    overlayThrottleMs: 45,
    maxFps: 0,
    vramTier: 'high',
    shaderQuality: 'pbr',
    rtsModelLod: 'standard',
    simScaling: 'full',
    shadowsEnabled: true,
    bloomEnabled: true,
    instancingEnabled: true,
  },
  super_max: {
    preset: 'super_max',
    resolutionScale: 1.0,
    unitLodHeight: 112,
    showBorderGlow: true,
    showWaterGrid: true,
    showDayNight: true,
    showClouds: true,
    showMapFlags: false,
    showCurvedLabels: true,
    edgeScrollEnabled: true,
    overlayThrottleMs: 40,
    maxFps: 0,
    vramTier: 'high',
    shaderQuality: 'pbr',
    rtsModelLod: 'standard',
    simScaling: 'full',
    shadowsEnabled: true,
    bloomEnabled: true,
    instancingEnabled: true,
  },
};

export function classifyHardware(input: HardwareProbeInput): HardwareProfile {
  const r = input.rendererString || 'Unknown GPU';
  const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(r);
  const isBudgetMobileGpu =
    /Mali-G52|Mali-G57|Mali-G31|Mali-T|PowerVR|Adreno \(TM\) [345]\d\d|Adreno \(TM\) 61[0-8]|Vivante|VideoCore/i.test(
      r
    );
  const isLegacyDesktopGpu =
    /Intel\(R\) HD Graphics|Intel\(R\) UHD Graphics 60\d|GMA|GeForce [2-7]\d\d|Radeon HD [2-6]\d\d\d|Mesa Intel.*HD/i.test(
      r
    ) ||
    !input.hasWebGL2 ||
    input.maxTextureSize <= 2048;

  const isLowRamOrCpu =
    (input.deviceMemoryGb > 0 && input.deviceMemoryGb <= 4) ||
    (input.hardwareConcurrency > 0 && input.hardwareConcurrency <= 4);
  const isMobileViewport = input.isTouchDevice || input.viewportWidth <= 640;

  if (isSoftwareGl) {
    return {
      gpuLabel: r,
      tier: 'potato',
      recommendedPreset: 'potato',
      recommendAndroidMode: isMobileViewport,
      isSoftwareGl: true,
      isMobileGpu: false,
      isLegacyGpu: true,
      maxTextureSize: input.maxTextureSize,
      hasWebGL2: input.hasWebGL2,
      summaryReason: 'Software WebGL detected — Potato Ultra-Low mode eliminates shadows, IBL & heavy shaders.',
    };
  }

  if (isBudgetMobileGpu || (isMobileViewport && isLowRamOrCpu)) {
    return {
      gpuLabel: r,
      tier: 'potato',
      recommendedPreset: 'potato',
      recommendAndroidMode: true,
      isSoftwareGl: false,
      isMobileGpu: true,
      isLegacyGpu: isLegacyDesktopGpu,
      maxTextureSize: input.maxTextureSize,
      hasWebGL2: input.hasWebGL2,
      summaryReason: 'Budget mobile GPU / <=4GB RAM (e.g. Galaxy A06) — Minimal VRAM & 30 FPS thermal-safe profile.',
    };
  }

  if (isLegacyDesktopGpu || isLowRamOrCpu) {
    return {
      gpuLabel: r,
      tier: 'potato',
      recommendedPreset: 'potato',
      recommendAndroidMode: isMobileViewport,
      isSoftwareGl: false,
      isMobileGpu: isMobileViewport,
      isLegacyGpu: true,
      maxTextureSize: input.maxTextureSize,
      hasWebGL2: input.hasWebGL2,
      summaryReason: 'Older integrated / low-VRAM GPU detected — Fast Lambert shaders & minimal VRAM enabled.',
    };
  }

  if (isMobileViewport) {
    return {
      gpuLabel: r,
      tier: 'low',
      recommendedPreset: 'super_fps',
      recommendAndroidMode: true,
      isSoftwareGl: false,
      isMobileGpu: true,
      isLegacyGpu: false,
      maxTextureSize: input.maxTextureSize,
      hasWebGL2: input.hasWebGL2,
      summaryReason: 'Handheld touch device — Super FPS 60+ with compact touch HUD.',
    };
  }

  if (/RTX|Radeon RX [6789]|Apple M[1-4]|GeForce GTX 1[60]|GTX 10[78]0/i.test(r) && input.maxTextureSize >= 4096) {
    return {
      gpuLabel: r,
      tier: 'high',
      recommendedPreset: 'ultra',
      recommendAndroidMode: false,
      isSoftwareGl: false,
      isMobileGpu: false,
      isLegacyGpu: false,
      maxTextureSize: input.maxTextureSize,
      hasWebGL2: input.hasWebGL2,
      summaryReason: 'Dedicated GPU detected — High-detail terrain & PBR rendering enabled.',
    };
  }

  return {
    gpuLabel: r,
    tier: 'mid',
    recommendedPreset: 'balanced',
    recommendAndroidMode: false,
    isSoftwareGl: false,
    isMobileGpu: false,
    isLegacyGpu: false,
    maxTextureSize: input.maxTextureSize,
    hasWebGL2: input.hasWebGL2,
    summaryReason: 'Standard desktop GPU — Balanced quality and 60 FPS cap.',
  };
}

let cachedHardwareProfile: HardwareProfile | null = null;

export function detectHardwareCapabilities(): HardwareProfile {
  if (cachedHardwareProfile) return cachedHardwareProfile;
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return classifyHardware({
      rendererString: 'Node Headless',
      maxTextureSize: 2048,
      hasWebGL2: true,
      deviceMemoryGb: 8,
      hardwareConcurrency: 4,
      devicePixelRatio: 1,
      viewportWidth: 1440,
      viewportHeight: 900,
      isTouchDevice: false,
    });
  }

  let rendererString = 'WebGL GPU';
  let maxTextureSize = 2048;
  let hasWebGL2 = false;
  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2');
    const gl = gl2 || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    hasWebGL2 = Boolean(gl2);
    if (gl && 'getParameter' in gl) {
      const wgl = gl as WebGLRenderingContext;
      maxTextureSize = Number(wgl.getParameter(wgl.MAX_TEXTURE_SIZE)) || 2048;
      const dbg = wgl.getExtension('WEBGL_debug_renderer_info');
      const unmasked = dbg ? String(wgl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '') : '';
      const base = String(wgl.getParameter(wgl.RENDERER) ?? '');
      rendererString = (unmasked || base || 'WebGL GPU').trim();
      wgl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // Keep conservative fallback
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const isTouchDevice =
    'ontouchstart' in window ||
    (navigator.maxTouchPoints ?? 0) > 0 ||
    window.matchMedia?.('(pointer: coarse)')?.matches === true;

  cachedHardwareProfile = classifyHardware({
    rendererString,
    maxTextureSize,
    hasWebGL2,
    deviceMemoryGb: Number(nav.deviceMemory) || 0,
    hardwareConcurrency: Number(navigator.hardwareConcurrency) || 0,
    devicePixelRatio: window.devicePixelRatio || 1,
    viewportWidth: window.innerWidth || 1280,
    viewportHeight: window.innerHeight || 720,
    isTouchDevice,
  });
  return cachedHardwareProfile;
}

export function resolveRenderBudgets(
  settings: PerformanceSettings,
  maxTextureSize = 4096,
  isSoftwareGl = false,
  devicePixelRatio = 1
): ResolvedRenderBudgets {
  const presetDefaults = OPTIMIZATION_PRESETS[settings.preset] ?? OPTIMIZATION_PRESETS.balanced;
  const vramTier: VramTier =
    settings.vramTier ??
    (isSoftwareGl && presetDefaults.vramTier === 'high' ? 'low' : presetDefaults.vramTier ?? 'standard');
  const shaderQuality: ShaderQuality = settings.shaderQuality ?? presetDefaults.shaderQuality ?? 'pbr';
  const rtsModelLod: RtsModelLod = settings.rtsModelLod ?? presetDefaults.rtsModelLod ?? 'standard';
  const simScaling: SimScalingMode = settings.simScaling ?? presetDefaults.simScaling ?? 'auto';

  const clampTex = (target: number): number => Math.min(target, Math.max(512, maxTextureSize));

  let gsTerrainW = 2560;
  let gsOverlayW = 2048;
  let gsBumpEnabled = true;
  let gsPmremEnabled = !isSoftwareGl;
  let gsAnisotropy = 4;
  let rtsGroundW = 1536;

  if (vramTier === 'minimal') {
    gsTerrainW = clampTex(1024);
    gsOverlayW = clampTex(1024);
    gsBumpEnabled = false;
    gsPmremEnabled = false;
    gsAnisotropy = 1;
    rtsGroundW = clampTex(512);
  } else if (vramTier === 'low') {
    gsTerrainW = clampTex(1536);
    gsOverlayW = clampTex(1280);
    gsBumpEnabled = false;
    gsPmremEnabled = false;
    gsAnisotropy = 1;
    rtsGroundW = clampTex(768);
  } else if (vramTier === 'standard') {
    gsTerrainW = clampTex(2560);
    gsOverlayW = clampTex(2048);
    gsBumpEnabled = !isSoftwareGl;
    gsPmremEnabled = !isSoftwareGl;
    gsAnisotropy = isSoftwareGl ? 1 : 2;
    rtsGroundW = clampTex(1280);
  } else {
    gsTerrainW = clampTex(settings.preset === 'super_max' ? 4096 : 3072);
    gsOverlayW = clampTex(settings.preset === 'super_max' ? 3072 : 2048);
    gsBumpEnabled = !isSoftwareGl;
    gsPmremEnabled = !isSoftwareGl;
    gsAnisotropy = isSoftwareGl ? 1 : settings.preset === 'super_max' ? 8 : 4;
    rtsGroundW = clampTex(2048);
  }

  if (shaderQuality === 'fast_lambert') {
    gsPmremEnabled = false;
    gsBumpEnabled = false;
  }

  const gsTerrainH = Math.round((gsTerrainW * 3) / 8);
  const gsOverlayH = Math.round((gsOverlayW * 3) / 8);
  const rtsGroundH = Math.round((rtsGroundW * 3) / 4);

  const isPotato = settings.preset === 'potato';
  const isSuperFps = settings.preset === 'super_fps';

  const basePr = isSoftwareGl ? 1 : Math.min(devicePixelRatio || 1, isPotato ? 1 : isSuperFps ? 1.25 : 2);
  const effScale = isSoftwareGl ? Math.min(settings.resolutionScale, 0.72) : settings.resolutionScale;
  const pixelRatio = Math.max(0.5, Number((basePr * effScale).toFixed(2)));

  const shadowsEnabled =
    !isSoftwareGl && (settings.shadowsEnabled ?? presetDefaults.shadowsEnabled ?? (!isPotato && !isSuperFps));
  const bloomEnabled =
    !isSoftwareGl && (settings.bloomEnabled ?? presetDefaults.bloomEnabled ?? false);

  return {
    effectivePreset: settings.preset,
    vramTier,
    shaderQuality,
    rtsModelLod,
    simScaling,
    pixelRatio,
    gsTerrainW,
    gsTerrainH,
    gsOverlayW,
    gsOverlayH,
    gsBumpEnabled,
    gsPmremEnabled,
    gsGlobeSegW: isPotato ? 48 : isSuperFps ? 64 : 112,
    gsGlobeSegH: isPotato ? 28 : isSuperFps ? 40 : 64,
    gsAnisotropy,
    gsMaxDetailed3dUnits: isPotato ? 48 : isSuperFps ? 96 : settings.preset === 'balanced' ? 180 : 360,
    rtsGroundW,
    rtsGroundH,
    rtsMaxTrees: rtsModelLod === 'ultra_low' ? 110 : rtsModelLod === 'low' ? 220 : 480,
    rtsMaxGrass: rtsModelLod === 'ultra_low' ? 0 : rtsModelLod === 'low' ? 120 : 480,
    rtsMaxRocks: rtsModelLod === 'ultra_low' ? 28 : rtsModelLod === 'low' ? 48 : 90,
    rtsMaxCloudPuffs: isPotato ? 0 : isSuperFps ? 4 : 12,
    rtsShadowsEnabled: shadowsEnabled,
    rtsShadowMapSize: isPotato ? 512 : isSuperFps ? 512 : settings.preset === 'balanced' ? 1024 : 2048,
    rtsBloomEnabled: bloomEnabled,
    rtsPmremEnabled: !isSoftwareGl && shaderQuality === 'pbr' && vramTier !== 'minimal' && vramTier !== 'low',
    rtsDprCap: isPotato ? 0.75 : isSuperFps ? 1.0 : 2.0,
    rtsMaxProjectiles: isPotato ? 64 : 110,
    rtsMaxParticles: isPotato ? 72 : isSuperFps ? 110 : 180,
  };
}

export function estimateVramUsageMb(
  settings: PerformanceSettings,
  maxTextureSize = 4096,
  isSoftwareGl = false
): VramEstimateBreakdown {
  const b = resolveRenderBudgets(settings, maxTextureSize, isSoftwareGl, 1);
  // RGBA8 = 4 bytes/px; mipmaps add +33% when enabled
  const texMb = (w: number, h: number, mips: boolean) => (w * h * 4 * (mips ? 1.333 : 1)) / (1024 * 1024);

  const gsTerrainMb =
    texMb(b.gsTerrainW, b.gsTerrainH, true) + (b.gsBumpEnabled ? texMb(b.gsTerrainW, b.gsTerrainH, true) : 0);
  const gsOverlayMb = texMb(b.gsOverlayW, b.gsOverlayH, false);
  const rtsTerrainMb = texMb(b.rtsGroundW, b.rtsGroundH, true);
  const iblAndShadowsMb =
    (b.gsPmremEnabled || b.rtsPmremEnabled ? 12 : 0) +
    (b.rtsShadowsEnabled ? (b.rtsShadowMapSize * b.rtsShadowMapSize * 4) / (1024 * 1024) : 0) +
    (b.rtsBloomEnabled ? 10 : 0);

  return {
    gsTerrainMb: Number(gsTerrainMb.toFixed(1)),
    gsOverlayMb: Number(gsOverlayMb.toFixed(1)),
    rtsTerrainMb: Number(rtsTerrainMb.toFixed(1)),
    iblAndShadowsMb: Number(iblAndShadowsMb.toFixed(1)),
    totalEstimatedMb: Number((gsTerrainMb + gsOverlayMb + rtsTerrainMb + iblAndShadowsMb).toFixed(1)),
  };
}
