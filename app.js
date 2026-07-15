import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const CV = globalThis.CVNSSConverter;

const els = {
  imageInput: $('imageInput'),
  dropzone: $('dropzone'),
  sourceCanvas: $('sourceCanvas'),
  sourceEmpty: $('sourceEmpty'),
  objectName: $('objectName'),
  intendedUse: $('intendedUse'),
  fidelity: $('fidelity'),
  depthScale: $('depthScale'),
  depthScaleOut: $('depthScaleOut'),
  analyzeBtn: $('analyzeBtn'),
  rebuildBtn: $('rebuildBtn'),
  metrics: $('metrics'),
  viewport: $('viewport'),
  viewportEmpty: $('viewportEmpty'),
  runtimeStatus: $('runtimeStatus'),
  modelStats: $('modelStats'),
  resetViewBtn: $('resetViewBtn'),
  toggleWireBtn: $('toggleWireBtn'),
  loadDemoBtn: $('loadDemoBtn'),
  jsonOutput: $('jsonOutput'),
  codeOutput: $('codeOutput'),
  promptOutput: $('promptOutput'),
  auditOutput: $('auditOutput'),
  copyActiveBtn: $('copyActiveBtn'),
  downloadJsonBtn: $('downloadJsonBtn'),
  downloadCodeBtn: $('downloadCodeBtn'),
  importEditedJsonBtn: $('importEditedJsonBtn'),
  cvnssStatus: $('cvnssStatus'),
  toast: $('toast')
};

const state = {
  image: null,
  imageName: null,
  imageDigest: null,
  analysis: null,
  spec: null,
  renderer: null,
  scene: null,
  camera: null,
  controls: null,
  modelRoot: null,
  wireframe: false,
  activeTab: 'json',
  sourceObjectUrl: null
};

const RESERVED = new Set([
  'break','case','catch','class','const','continue','debugger','default','delete','do','else','export','extends',
  'finally','for','function','if','import','in','instanceof','let','new','return','super','switch','this','throw',
  'try','typeof','var','void','while','with','yield','await','enum','implements','interface','package','private',
  'protected','public','static'
]);

function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round(value, digits = 4) {
  const p = 10 ** digits;
  return Math.round(value * p) / p;
}

function cvnss(text) {
  if (!CV) return String(text ?? '');
  return CV.fromCqn(String(text ?? '')).cvss;
}

function safeAsciiFallback(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase();
}

function idCvnss(text, fallback = 'doi_tuzh') {
  const encoded = cvnss(text).toLowerCase();
  let id = encoded
    .replace(/[^a-z0-9_$]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  if (!id) id = safeAsciiFallback(text).replace(/[^a-z0-9_$]+/g, '_').replace(/^_+|_+$/g, '') || fallback;
  if (/^[0-9]/.test(id)) id = `v_${id}`;
  if (RESERVED.has(id)) id = `${id}_cv`;
  return id;
}

function titleCvnss(text) {
  return cvnss(text).replace(/\s+/g, '_');
}

function initCvnssAudit() {
  if (!CV) {
    els.cvnssStatus.textContent = 'CVNSS: không nạp được';
    els.cvnssStatus.style.borderColor = '#6b2b38';
    return;
  }
  const test = CV.selfTest();
  const audit = CV.audit();
  els.cvnssStatus.textContent = test.ok ? `CVNSS ${CV.VERSION} · PASS` : `CVNSS ${CV.VERSION} · FAIL`;
  els.auditOutput.value = JSON.stringify({ converter: audit, selfTest: test }, null, 2);
}

function initThree() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07101a);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 1000);
  camera.position.set(6, 4.2, 8.5);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  els.viewport.prepend(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.set(0, 0.35, 0);

  const hemi = new THREE.HemisphereLight(0xbfdcff, 0x14202c, 1.5);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, 3.2);
  key.position.set(5, 8, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x67ffd2, 1.15);
  rim.position.set(-6, 3, -5);
  scene.add(rim);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(10, 96),
    new THREE.MeshStandardMaterial({ color: 0x07111b, roughness: 0.92, metalness: 0.05 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.25;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(20, 40, 0x24516a, 0x102838);
  grid.position.y = -2.24;
  scene.add(grid);

  state.renderer = renderer;
  state.scene = scene;
  state.camera = camera;
  state.controls = controls;

  const ro = new ResizeObserver(() => resizeThree());
  ro.observe(els.viewport);
  resizeThree();

  function loop() {
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  loop();
}

function resizeThree() {
  if (!state.renderer) return;
  const rect = els.viewport.getBoundingClientRect();
  const w = Math.max(1, rect.width);
  const h = Math.max(1, rect.height);
  state.renderer.setSize(w, h, false);
  state.camera.aspect = w / h;
  state.camera.updateProjectionMatrix();
}

function resetView() {
  if (!state.camera || !state.controls) return;
  state.camera.position.set(6, 4.2, 8.5);
  state.controls.target.set(0, 0.35, 0);
  state.controls.update();
}

function clearModel() {
  if (!state.modelRoot) return;
  state.scene.remove(state.modelRoot);
  state.modelRoot.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose?.();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => m.dispose?.());
    }
  });
  state.modelRoot = null;
}

function parseColor(hex, fallback = '#718096') {
  try { return new THREE.Color(hex || fallback); } catch { return new THREE.Color(fallback); }
}

function createMaterial(materialSpec, wireframe = false) {
  return new THREE.MeshStandardMaterial({
    color: parseColor(materialSpec?.baseColor || '#718096'),
    roughness: clamp(Number(materialSpec?.roughness ?? 0.62), 0, 1),
    metalness: clamp(Number(materialSpec?.metalness ?? 0.15), 0, 1),
    wireframe,
    side: THREE.DoubleSide
  });
}

function geometryFromComponent(component) {
  const g = component.geometry || {};
  const type = g.type || component.primitive || 'box';
  switch (type) {
    case 'silhouette-extrude': {
      const pts = Array.isArray(g.points) ? g.points : [];
      const shape = new THREE.Shape();
      if (pts.length < 3) return new THREE.BoxGeometry(1, 1, 0.3);
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) shape.lineTo(pts[i][0], pts[i][1]);
      shape.closePath();
      const depth = Number(g.depth ?? 0.4);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth,
        steps: 1,
        bevelEnabled: true,
        bevelThickness: Math.min(depth * 0.12, 0.08),
        bevelSize: Math.min(depth * 0.1, 0.06),
        bevelSegments: 2,
        curveSegments: 8
      });
      geo.translate(0, 0, -depth / 2);
      geo.computeVertexNormals();
      return geo;
    }
    case 'box':
      return new THREE.BoxGeometry(g.width ?? 1, g.height ?? 1, g.depth ?? 1, g.segmentsX ?? 1, g.segmentsY ?? 1, g.segmentsZ ?? 1);
    case 'sphere':
      return new THREE.SphereGeometry(g.radius ?? 0.5, g.widthSegments ?? 48, g.heightSegments ?? 32);
    case 'ellipsoid': {
      const geo = new THREE.SphereGeometry(0.5, g.widthSegments ?? 48, g.heightSegments ?? 32);
      const s = g.scale || [1, 1, 1];
      geo.scale(s[0], s[1], s[2]);
      return geo;
    }
    case 'cylinder':
      return new THREE.CylinderGeometry(g.radiusTop ?? 0.5, g.radiusBottom ?? 0.5, g.height ?? 1, g.radialSegments ?? 48, g.heightSegments ?? 2);
    case 'cone':
      return new THREE.ConeGeometry(g.radius ?? 0.5, g.height ?? 1, g.radialSegments ?? 48, g.heightSegments ?? 2);
    case 'torus':
      return new THREE.TorusGeometry(g.radius ?? 0.5, g.tube ?? 0.12, g.radialSegments ?? 20, g.tubularSegments ?? 64);
    case 'plane-card':
      return new THREE.PlaneGeometry(g.width ?? 1, g.height ?? 1, g.widthSegments ?? 1, g.heightSegments ?? 1);
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

function applyTransform(object, transform = {}) {
  const p = transform.position || [0, 0, 0];
  const r = transform.rotation || [0, 0, 0];
  const s = transform.scale || [1, 1, 1];
  object.position.set(Number(p[0] || 0), Number(p[1] || 0), Number(p[2] || 0));
  object.rotation.set(Number(r[0] || 0), Number(r[1] || 0), Number(r[2] || 0));
  object.scale.set(Number(s[0] || 1), Number(s[1] || 1), Number(s[2] || 1));
}

function buildPreview(spec) {
  clearModel();
  const root = new THREE.Group();
  root.name = spec?.targetName?.cvnss || 'moy_hihl';
  state.scene.add(root);
  state.modelRoot = root;

  const materials = new Map((spec.materials || []).map((m) => [m.id, createMaterial(m, state.wireframe)]));
  const nodes = new Map();
  let meshCount = 0;
  let vertices = 0;

  for (const component of spec.componentTree || []) {
    let node;
    if (component.primitive === 'group' || component.geometry?.type === 'group') {
      node = new THREE.Group();
    } else {
      const geometry = geometryFromComponent(component);
      const material = materials.get(component.materialRef) || createMaterial({ baseColor: '#718096' }, state.wireframe);
      node = new THREE.Mesh(geometry, material.clone());
      node.castShadow = true;
      node.receiveShadow = true;
      meshCount += 1;
      vertices += geometry.attributes?.position?.count || 0;
    }
    node.name = component.labelCvnss || component.id;
    node.userData = {
      id: component.id,
      nhanCqn: component.labelCqn,
      nhanCvnss: component.labelCvnss,
      evidenceRefs: component.evidenceRefs || []
    };
    applyTransform(node, component.transform);
    nodes.set(component.id, node);
  }

  for (const component of spec.componentTree || []) {
    const node = nodes.get(component.id);
    const parent = component.parent ? nodes.get(component.parent) : root;
    (parent || root).add(node);
  }

  root.rotation.y = -0.22;
  fitCameraToObject(root);
  els.viewportEmpty.style.display = 'none';
  els.runtimeStatus.textContent = `Đã dựng ${spec.targetName?.cvnss || 'moy_hihl'} từ Canonical JSON`;
  els.modelStats.textContent = `${meshCount} meshes · ${vertices.toLocaleString('vi-VN')} vertices`;
}

function fitCameraToObject(object) {
  const box = new THREE.Box3().setFromObject(object);
  if (box.isEmpty()) return;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z, 1);
  const dist = maxDim * 2.15;
  state.camera.position.set(center.x + dist * 0.8, center.y + dist * 0.52, center.z + dist * 1.05);
  state.controls.target.copy(center);
  state.camera.near = Math.max(0.01, dist / 1000);
  state.camera.far = dist * 20;
  state.camera.updateProjectionMatrix();
  state.controls.update();
}

async function loadImageFromBlob(blob, name = 'object.png') {
  if (state.sourceObjectUrl) URL.revokeObjectURL(state.sourceObjectUrl);
  const url = URL.createObjectURL(blob);
  state.sourceObjectUrl = url;
  const img = new Image();
  img.decoding = 'async';
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = url;
  });
  state.image = img;
  state.imageName = name;
  state.imageDigest = await sha256Hex(await blob.arrayBuffer());
  drawSourceImage();
  els.sourceEmpty.style.display = 'none';
  els.runtimeStatus.textContent = 'Ảnh đã nạp · sẵn sàng phân tích';
  toast(`Đã nạp ${name}`);
}

function drawSourceImage() {
  const canvas = els.sourceCanvas;
  const ctx = canvas.getContext('2d');
  const img = state.image;
  if (!img) return;
  const maxW = 960;
  const maxH = 640;
  const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1);
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
}

async function sha256Hex(arrayBuffer) {
  try {
    const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

function imagePixels(maxSide = 512) {
  const img = state.image;
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(8, Math.round(img.naturalWidth * scale));
  const height = Math.max(8, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, width, height);
  return { width, height, data: ctx.getImageData(0, 0, width, height).data, canvas };
}

function rgbDistance(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function meanColor(samples) {
  if (!samples.length) return [127, 127, 127];
  const sum = samples.reduce((acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]], [0, 0, 0]);
  return sum.map((v) => Math.round(v / samples.length));
}

function getPixel(data, width, x, y) {
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
}

function estimateBackground(data, width, height) {
  const samples = [];
  const pad = Math.max(1, Math.floor(Math.min(width, height) * 0.035));
  const corners = [
    [0, 0], [width - pad, 0], [0, height - pad], [width - pad, height - pad]
  ];
  for (const [sx, sy] of corners) {
    for (let y = sy; y < Math.min(height, sy + pad); y += 1) {
      for (let x = sx; x < Math.min(width, sx + pad); x += 1) {
        const p = getPixel(data, width, x, y);
        if (p[3] > 20) samples.push(p.slice(0, 3));
      }
    }
  }
  const mean = meanColor(samples);
  const variance = samples.length
    ? samples.reduce((acc, c) => acc + rgbDistance(c, mean) ** 2, 0) / samples.length
    : 0;
  return { color: mean, std: Math.sqrt(variance) };
}

function buildMask(data, width, height, bg) {
  const hasAlpha = (() => {
    let transparent = 0;
    for (let i = 3; i < data.length; i += 4 * 31) if (data[i] < 245) transparent += 1;
    return transparent > 2;
  })();
  const threshold = clamp(42 + bg.std * 0.9, 34, 112);
  let mask = new Uint8Array(width * height);
  let count = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const p = getPixel(data, width, x, y);
      const fg = hasAlpha ? p[3] > 40 : rgbDistance(p, bg.color) > threshold;
      if (fg) { mask[y * width + x] = 1; count += 1; }
    }
  }
  let occupancy = count / mask.length;

  if (occupancy < 0.015 || occupancy > 0.93) {
    mask = new Uint8Array(width * height);
    count = 0;
    const cx = width / 2;
    const cy = height / 2;
    const maxR = Math.hypot(cx, cy);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const p = getPixel(data, width, x, y);
        const centerWeight = 1 - Math.hypot(x - cx, y - cy) / maxR;
        const fg = rgbDistance(p, bg.color) > Math.max(24, threshold * 0.55) && centerWeight > 0.08;
        if (fg) { mask[y * width + x] = 1; count += 1; }
      }
    }
    occupancy = count / mask.length;
  }

  return { mask, occupancy, threshold, hasAlpha };
}

function maskBounds(mask, width, height) {
  let minX = width, minY = height, maxX = -1, maxY = -1, sx = 0, sy = 0, count = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!mask[y * width + x]) continue;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      sx += x; sy += y; count += 1;
    }
  }
  if (!count) return { minX: 0, minY: 0, maxX: width - 1, maxY: height - 1, width, height, count: 0, centroid: [0.5, 0.5] };
  return {
    minX, minY, maxX, maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    count,
    centroid: [sx / count / width, sy / count / height]
  };
}

function dominantColors(data, mask, width, height, maxColors = 5) {
  const bins = new Map();
  const stride = Math.max(1, Math.floor((width * height) / 60000));
  for (let idx = 0; idx < mask.length; idx += stride) {
    if (!mask[idx]) continue;
    const i = idx * 4;
    const r = Math.round(data[i] / 32) * 32;
    const g = Math.round(data[i + 1] / 32) * 32;
    const b = Math.round(data[i + 2] / 32) * 32;
    const key = `${clamp(r,0,255)},${clamp(g,0,255)},${clamp(b,0,255)}`;
    bins.set(key, (bins.get(key) || 0) + 1);
  }
  return [...bins.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxColors)
    .map(([key, count]) => {
      const [r, g, b] = key.split(',').map(Number);
      return { hex: `#${[r,g,b].map((v) => v.toString(16).padStart(2, '0')).join('')}`, weight: count };
    });
}

function edgeDensity(data, width, height, mask) {
  let edges = 0;
  let samples = 0;
  const lum = (i) => data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
  const step = Math.max(1, Math.floor(Math.max(width, height) / 240));
  for (let y = 1; y < height - 1; y += step) {
    for (let x = 1; x < width - 1; x += step) {
      const idx = y * width + x;
      if (!mask[idx]) continue;
      const i = idx * 4;
      const gx = Math.abs(lum(i + 4) - lum(i - 4));
      const gy = Math.abs(lum(i + width * 4) - lum(i - width * 4));
      if (gx + gy > 58) edges += 1;
      samples += 1;
    }
  }
  return samples ? edges / samples : 0;
}

function symmetryScore(mask, width, height, bounds) {
  let same = 0;
  let total = 0;
  const mid = (bounds.minX + bounds.maxX) / 2;
  for (let y = bounds.minY; y <= bounds.maxY; y += 2) {
    for (let x = bounds.minX; x <= mid; x += 2) {
      const mirror = Math.round(2 * mid - x);
      if (mirror < 0 || mirror >= width) continue;
      const a = mask[y * width + x];
      const b = mask[y * width + mirror];
      if (a === b) same += 1;
      total += 1;
    }
  }
  return total ? same / total : 0;
}

function silhouettePolygon(mask, width, height, bounds, sampleCount = 36) {
  const top = [];
  const bottom = [];
  const n = clamp(sampleCount, 12, 64);
  for (let i = 0; i < n; i += 1) {
    const x = Math.round(bounds.minX + (i / (n - 1)) * Math.max(1, bounds.width - 1));
    let yTop = null;
    let yBottom = null;
    for (let y = bounds.minY; y <= bounds.maxY; y += 1) {
      if (mask[y * width + x]) { yTop = y; break; }
    }
    for (let y = bounds.maxY; y >= bounds.minY; y -= 1) {
      if (mask[y * width + x]) { yBottom = y; break; }
    }
    if (yTop !== null) top.push([x, yTop]);
    if (yBottom !== null) bottom.push([x, yBottom]);
  }
  const raw = [...top, ...bottom.reverse()];
  if (raw.length < 6) {
    return [[-2,-1], [2,-1], [2,1], [-2,1]];
  }
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  const modelWidth = 4;
  const modelHeight = clamp(modelWidth * bounds.height / Math.max(1, bounds.width), 0.8, 6.5);
  return raw.map(([x, y]) => [
    round((x - centerX) / Math.max(1, bounds.width) * modelWidth, 4),
    round(-(y - centerY) / Math.max(1, bounds.height) * modelHeight, 4)
  ]);
}

function classifyObject(name, analysis) {
  const n = safeAsciiFallback(name);
  if (/\b(tau|thuyen|ship|boat|vessel)\b/.test(n)) return 'ship';
  if (/\b(o to|oto|xe hoi|car|automobile)\b/.test(n)) return 'car';
  if (/\b(may bay|airplane|aircraft|plane)\b/.test(n)) return 'aircraft';
  if (/\b(chai|lo|bottle|jar)\b/.test(n)) return 'bottle';
  if (/\b(cay|tree)\b/.test(n)) return 'tree';
  if (analysis.aspectRatio > 2.4) return 'elongated-object';
  if (analysis.aspectRatio < 0.48) return 'vertical-object';
  return 'generic-object';
}

function analyzeImage() {
  const { width, height, data } = imagePixels(512);
  const bg = estimateBackground(data, width, height);
  const { mask, occupancy, threshold, hasAlpha } = buildMask(data, width, height, bg);
  const bounds = maskBounds(mask, width, height);
  const colors = dominantColors(data, mask, width, height);
  const edges = edgeDensity(data, width, height, mask);
  const symmetry = symmetryScore(mask, width, height, bounds);
  const points = silhouettePolygon(mask, width, height, bounds, els.fidelity.value === 'reference-fidelity' ? 52 : 34);
  const aspectRatio = bounds.width / Math.max(1, bounds.height);
  const bboxCoverage = (bounds.width * bounds.height) / (width * height);
  const isolation = clamp(1 - Math.abs(occupancy - 0.38) * 1.15, 0, 1);
  const silhouetteReadability = clamp(0.55 + bboxCoverage * 0.55 - (occupancy > 0.88 ? 0.45 : 0), 0, 1);
  const depthInference = clamp(0.42 + symmetry * 0.22 + Math.min(edges, 0.45) * 0.4, 0.2, 0.86);
  const confidence = clamp((isolation + silhouetteReadability + depthInference + (1 - clamp(bg.std / 120, 0, 0.5))) / 4, 0.28, 0.89);
  const suitability = confidence >= 0.7 ? 'pass' : confidence >= 0.45 ? 'conditional' : 'reject';
  const orientation = aspectRatio > 1.45 ? 'horizontal' : aspectRatio < 0.68 ? 'vertical' : 'compact';

  const analysis = {
    imageSize: { width: state.image.naturalWidth, height: state.image.naturalHeight },
    workingSize: { width, height },
    backgroundEstimate: { color: rgbToHex(bg.color), variationStd: round(bg.std, 3) },
    segmentation: { method: hasAlpha ? 'alpha-aware foreground mask' : 'corner-color distance mask', threshold: round(threshold, 2), occupancy: round(occupancy, 4) },
    boundingBox: {
      x: round(bounds.minX / width, 5),
      y: round(bounds.minY / height, 5),
      width: round(bounds.width / width, 5),
      height: round(bounds.height / height, 5)
    },
    centroid: bounds.centroid.map((v) => round(v, 5)),
    aspectRatio: round(aspectRatio, 4),
    orientation,
    symmetryScore: round(symmetry, 4),
    edgeDensity: round(edges, 4),
    dominantColors: colors.map((c) => c.hex),
    silhouettePoints: points,
    scores: {
      objectIsolation: round(isolation, 4),
      silhouetteReadability: round(silhouetteReadability, 4),
      depthInference: round(depthInference, 4)
    },
    confidence: round(confidence, 4),
    suitability
  };
  analysis.objectClass = classifyObject(els.objectName.value, analysis);
  return analysis;
}

function rgbToHex(rgb) {
  return `#${rgb.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('')}`;
}

function makeMaterialSet(analysis) {
  const palette = analysis.dominantColors.length ? analysis.dominantColors : ['#718096', '#9aa8b6'];
  const main = palette[0];
  const secondary = palette[1] || main;
  return [
    {
      id: idCvnss('vật liệu chính'),
      labelCqn: 'vật liệu chính',
      labelCvnss: titleCvnss('vật liệu chính'),
      shaderModel: 'MeshStandardMaterial',
      baseColor: main,
      roughness: round(clamp(0.72 - analysis.edgeDensity * 0.35, 0.28, 0.85), 3),
      metalness: analysis.objectClass === 'ship' || analysis.objectClass === 'car' || analysis.objectClass === 'aircraft' ? 0.42 : 0.12,
      evidenceRefs: ['full-object']
    },
    {
      id: idCvnss('vật liệu phụ'),
      labelCqn: 'vật liệu phụ',
      labelCvnss: titleCvnss('vật liệu phụ'),
      shaderModel: 'MeshStandardMaterial',
      baseColor: secondary,
      roughness: 0.58,
      metalness: 0.22,
      evidenceRefs: ['full-object']
    },
    {
      id: idCvnss('vật liệu tối'),
      labelCqn: 'vật liệu tối',
      labelCvnss: titleCvnss('vật liệu tối'),
      shaderModel: 'MeshStandardMaterial',
      baseColor: '#202833',
      roughness: 0.48,
      metalness: 0.35,
      evidenceRefs: ['inferred-details']
    }
  ];
}

function makeComponent(idText, labelCqn, parent, geometry, materialRef, transform = {}, evidenceRefs = ['full-object']) {
  return {
    id: idCvnss(idText),
    labelCqn,
    labelCvnss: titleCvnss(labelCqn),
    parent: parent ? idCvnss(parent) : null,
    primitive: geometry.type === 'group' ? 'group' : geometry.type,
    geometry,
    materialRef: materialRef || null,
    transform: {
      position: transform.position || [0, 0, 0],
      rotation: transform.rotation || [0, 0, 0],
      scale: transform.scale || [1, 1, 1]
    },
    evidenceRefs
  };
}

function makeComponents(analysis, materials) {
  const components = [];
  const rootText = 'nhóm gốc';
  const mainMat = materials[0].id;
  const auxMat = materials[1].id;
  const darkMat = materials[2].id;
  const modelWidth = 4;
  const modelHeight = clamp(modelWidth / analysis.aspectRatio, 0.8, 6.5);
  const depth = Number(els.depthScale.value);

  components.push(makeComponent(rootText, 'nhóm gốc', null, { type: 'group' }, null));
  components.push(makeComponent(
    'thân chính',
    'thân chính',
    rootText,
    { type: 'silhouette-extrude', points: analysis.silhouettePoints, depth },
    mainMat,
    { position: [0, 0, 0] },
    ['full-object']
  ));

  switch (analysis.objectClass) {
    case 'ship': {
      components.push(makeComponent('cabin chính', 'cabin chính', rootText, {
        type: 'box', width: modelWidth * 0.28, height: modelHeight * 0.34, depth: depth * 0.75
      }, auxMat, { position: [modelWidth * 0.08, modelHeight * 0.20, 0] }, ['upper-structure']));
      components.push(makeComponent('cột ăng ten', 'cột ăng ten', rootText, {
        type: 'cylinder', radiusTop: 0.035, radiusBottom: 0.055, height: modelHeight * 0.72, radialSegments: 24
      }, darkMat, { position: [modelWidth * 0.09, modelHeight * 0.58, 0] }, ['upper-structure']));
      break;
    }
    case 'car': {
      const wheelR = Math.max(0.22, modelHeight * 0.18);
      for (const [name, x] of [['bánh trước', modelWidth * 0.28], ['bánh sau', -modelWidth * 0.28]]) {
        components.push(makeComponent(name, name, rootText, {
          type: 'torus', radius: wheelR, tube: wheelR * 0.34, radialSegments: 18, tubularSegments: 48
        }, darkMat, { position: [x, -modelHeight * 0.34, depth * 0.54] }, ['lower-structure']));
      }
      break;
    }
    case 'aircraft': {
      components.push(makeComponent('thân trục', 'thân trục', rootText, {
        type: 'cylinder', radiusTop: modelHeight * 0.14, radiusBottom: modelHeight * 0.18, height: modelWidth * 0.78, radialSegments: 36
      }, auxMat, { position: [0, 0, 0], rotation: [0, 0, Math.PI / 2] }, ['centerline']));
      break;
    }
    case 'bottle': {
      components.push(makeComponent('cổ chai', 'cổ chai', rootText, {
        type: 'cylinder', radiusTop: modelWidth * 0.12, radiusBottom: modelWidth * 0.15, height: modelHeight * 0.28, radialSegments: 36
      }, auxMat, { position: [0, modelHeight * 0.48, 0] }, ['upper-structure']));
      break;
    }
    case 'tree': {
      components.push(makeComponent('thân cây', 'thân cây', rootText, {
        type: 'cylinder', radiusTop: modelWidth * 0.06, radiusBottom: modelWidth * 0.11, height: modelHeight * 0.66, radialSegments: 24
      }, darkMat, { position: [0, -modelHeight * 0.12, 0] }, ['centerline']));
      components.push(makeComponent('tán cây', 'tán cây', rootText, {
        type: 'ellipsoid', scale: [modelWidth * 0.9, modelHeight * 0.5, depth * 1.4]
      }, auxMat, { position: [0, modelHeight * 0.25, 0] }, ['upper-structure']));
      break;
    }
  }
  return components;
}

function namingMapForComponents(components) {
  const map = {};
  for (const c of components) {
    map[c.labelCqn] = {
      cvnss: cvnss(c.labelCqn),
      identifier: c.id,
      label: c.labelCvnss
    };
  }
  const required = ['tạo mô hình', 'tạo hình học', 'tạo vật liệu', 'áp dụng biến đổi', 'nhóm gốc', 'máy ảnh', 'ánh sáng', 'kết xuất'];
  for (const text of required) {
    map[text] = { cvnss: cvnss(text), identifier: idCvnss(text), label: titleCvnss(text) };
  }
  return map;
}

function createGeometryAst(components) {
  return {
    astVersion: '1.0.0',
    root: idCvnss('nhóm gốc'),
    nodes: components.map((c) => ({
      id: c.id,
      op: c.primitive === 'group' ? 'GroupNode' : 'PrimitiveNode',
      primitive: c.geometry.type,
      parent: c.parent,
      params: c.geometry,
      transform: c.transform,
      materialRef: c.materialRef,
      labelCvnss: c.labelCvnss
    }))
  };
}

function makeSpec(analysis) {
  const name = els.objectName.value.trim() || 'đối tượng 3D';
  const materials = makeMaterialSet(analysis);
  const components = makeComponents(analysis, materials);
  const namingMap = namingMapForComponents(components);
  const converterAudit = CV ? CV.audit() : null;
  const converterTest = CV ? CV.selfTest() : null;
  const now = new Date().toISOString();

  const spec = {
    schema: 'CVNSS4.0-Canonical-Object-IR',
    schemaVersion: '1.0.0',
    generatedAt: now,
    generator: {
      name: 'CVNSS4.0 Image to Three.js Studio',
      version: '1.0.0',
      runtime: 'browser-static-github-pages',
      analysisMode: 'deterministic-offline-image-heuristic'
    },
    targetName: {
      cqn: name,
      cvnss: cvnss(name),
      identifier: idCvnss(name)
    },
    sourceImage: {
      fileName: state.imageName,
      sha256: state.imageDigest,
      width: state.image.naturalWidth,
      height: state.image.naturalHeight,
      embedded: false
    },
    intendedUse: els.intendedUse.value,
    fidelityPolicy: els.fidelity.value,
    suitability: {
      verdict: analysis.suitability,
      confidence: analysis.confidence,
      reason: analysis.suitability === 'pass'
        ? 'Silhouette and foreground separation are sufficiently readable for a procedural approximation.'
        : 'Single-image reconstruction remains approximate; hidden surfaces and exact depth are unresolved.'
    },
    architectureCompatibility: {
      paradigm: 'image-to-canonical-ir-to-procedural-code',
      reconstructionType: 'code-native procedural approximation',
      exactPhotogrammetry: false,
      objectSculptSpecInspired: true,
      deterministicOfflineBaseline: true
    },
    preSpecAssessment: {
      objectClass: {
        primaryType: analysis.objectClass,
        formLanguage: [analysis.orientation, 'silhouette-driven'],
        structureKind: ['hierarchical-component-tree'],
        motionPotential: els.intendedUse.value === 'robot-simulation' ? ['action-ready-candidate'] : ['static-by-default'],
        materialFamilies: materials.map((m) => m.labelCvnss)
      },
      complexity: {
        tier: analysis.edgeDensity > 0.28 ? 'complex' : analysis.edgeDensity > 0.14 ? 'moderate' : 'simple',
        scores: {
          silhouetteComplexity: round(clamp(analysis.edgeDensity * 3, 0, 1), 4),
          componentCount: components.length,
          hierarchyDepth: 2,
          repetitionDensity: analysis.objectClass === 'car' ? 0.35 : 0.1,
          materialLayerCount: materials.length,
          localDetailDensity: analysis.edgeDensity,
          occlusionRisk: round(1 - analysis.scores.depthInference, 4),
          actionReadinessNeed: els.intendedUse.value === 'robot-simulation' ? 1 : 0.25
        },
        estimatedCounts: {
          macroComponents: components.length,
          mesoComponents: Math.max(0, components.length - 2),
          microFeatureGroups: 0,
          materialLayers: materials.length,
          repetitionSystems: analysis.objectClass === 'car' ? 1 : 0
        }
      },
      unknownsToResolveBeforeImplementation: [
        'Exact backside topology is not observed.',
        'Absolute dimensions are unavailable without scale reference.',
        'Depth and hidden attachments remain hypotheses until more views are supplied.'
      ]
    },
    qualityContract: {
      qualityBar: els.fidelity.value,
      definitionOfDone: [
        'Rendered silhouette remains recognizably consistent with the source image.',
        'All generated runtime identifiers and labels follow the CVNSS4.0 naming map.',
        'Unobserved geometry remains traceable through ambiguityRegistry.',
        'Canonical JSON can regenerate the Three.js preview deterministically.'
      ],
      minimumSpecDepth: {
        macroComponents: 1,
        mesoComponents: Math.max(0, components.length - 2),
        microFeatureGroups: 0,
        materialLayers: materials.length,
        repetitionSystems: analysis.objectClass === 'car' ? 1 : 0,
        reviewViewpoints: 3
      },
      visualDeltaChecks: [
        'silhouette and negative-space delta',
        'component hierarchy delta',
        'dominant-color and material-response delta',
        'hidden-geometry ambiguity delta'
      ]
    },
    coordinateFrame: {
      unit: 'normalized-object-unit',
      right: '+X',
      up: '+Y',
      forward: '+Z',
      sourceImagePlane: 'XY',
      inferredDepthAxis: 'Z'
    },
    visualEvidence: [
      {
        id: 'full-object',
        source: state.imageName,
        imageRegion: analysis.boundingBox,
        confidence: analysis.confidence,
        observations: {
          objectClass: analysis.objectClass,
          orientation: analysis.orientation,
          aspectRatio: analysis.aspectRatio,
          symmetryScore: analysis.symmetryScore,
          edgeDensity: analysis.edgeDensity,
          dominantColors: analysis.dominantColors,
          silhouettePoints: analysis.silhouettePoints
        }
      },
      {
        id: 'inferred-details',
        source: 'heuristic-prior',
        confidence: round(Math.max(0.25, analysis.confidence - 0.22), 4),
        observations: {
          note: 'Secondary primitives are inferred from object-name hints and visible aspect ratios, not measured geometry.'
        }
      }
    ],
    imageFeatureVector: analysis,
    assumptions: [
      'The source image provides only one projected view; hidden geometry is not directly observed.',
      'Silhouette extrusion is the deterministic baseline geometry.',
      'Depth is controlled by inferredDepth and may be revised by ChatGPT/Codex or a future depth model.',
      'Secondary primitives are semantic priors, not photogrammetric measurements.'
    ],
    ambiguityRegistry: [
      {
        id: 'AMB-DEPTH-001',
        region: 'global-hidden-depth',
        status: 'unobserved',
        hypotheses: [
          { value: 'thin-extrusion', probability: 0.35 },
          { value: 'moderate-volume', probability: 0.5 },
          { value: 'deep-volume', probability: 0.15 }
        ],
        selected: 'moderate-volume',
        control: { parameter: 'inferredDepth', value: Number(els.depthScale.value) }
      },
      {
        id: 'AMB-BACKSIDE-001',
        region: 'backside',
        status: 'unobserved',
        hypotheses: [
          { value: 'mirror-front', probability: 0.45 },
          { value: 'simplified-back', probability: 0.4 },
          { value: 'domain-specific-back', probability: 0.15 }
        ],
        selected: 'simplified-back'
      }
    ],
    cvnssNamingPolicy: {
      source: 'cqn',
      target: 'cvss',
      converterVersion: CV?.VERSION || 'unavailable',
      ruleSet: CV?.RULESET || null,
      selfTestPassed: Boolean(converterTest?.ok),
      audit: converterAudit,
      rule: 'All generated function names, variable names, node IDs, and object labels use CVNSS4.0-safe ASCII identifiers. Vietnamese CQN labels remain only as audit metadata.'
    },
    cvnssNamingMap: namingMap,
    materials,
    componentTree: components,
    geometryAst: createGeometryAst(components),
    sculptPipeline: {
      currentPass: 'blockout',
      passes: [
        'blockout',
        'structural-pass',
        'form-refinement',
        'material-pass',
        'surface-pass',
        'lighting-pass',
        'interaction-pass',
        'optimization-pass'
      ],
      reviewHistory: []
    },
    performanceBudget: {
      targetPlatform: 'modern-browser-webgl2',
      targetFps: 60,
      maxMeshesSuggested: 120,
      maxVerticesSuggested: 250000
    },
    nextAIRefinement: {
      recommended: true,
      tasks: [
        'Inspect silhouette points and component hierarchy against the original image.',
        'Resolve ambiguityRegistry without deleting uncertainty history.',
        'Replace guessed secondary primitives when visual evidence contradicts them.',
        'Preserve CVNSS4.0 identifiers in all generated Three.js code.',
        'Return updated Canonical JSON plus executable Three.js ES module.'
      ]
    }
  };

  spec.threejsCode = generateThreeCode(spec);
  spec.chatgptInstruction = buildChatGptInstruction(spec);
  return spec;
}

function jsString(value) {
  return JSON.stringify(value);
}

function geometryCode(component, names) {
  const g = component.geometry || {};
  const T = 'THREE';
  switch (g.type) {
    case 'silhouette-extrude': {
      const pts = JSON.stringify(g.points || []);
      return `(() => {\n    const ${names.points} = ${pts};\n    const ${names.shape} = new ${T}.Shape();\n    ${names.shape}.moveTo(${names.points}[0][0], ${names.points}[0][1]);\n    for (let ${names.index} = 1; ${names.index} < ${names.points}.length; ${names.index} += 1) {\n      ${names.shape}.lineTo(${names.points}[${names.index}][0], ${names.points}[${names.index}][1]);\n    }\n    ${names.shape}.closePath();\n    const ${names.geo} = new ${T}.ExtrudeGeometry(${names.shape}, { depth: ${Number(g.depth ?? 0.4)}, steps: 1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2 });\n    ${names.geo}.translate(0, 0, -${Number(g.depth ?? 0.4)} / 2);\n    return ${names.geo};\n  })()`;
    }
    case 'box': return `new ${T}.BoxGeometry(${g.width ?? 1}, ${g.height ?? 1}, ${g.depth ?? 1})`;
    case 'sphere': return `new ${T}.SphereGeometry(${g.radius ?? 0.5}, ${g.widthSegments ?? 48}, ${g.heightSegments ?? 32})`;
    case 'ellipsoid': return `(() => { const ${names.geo} = new ${T}.SphereGeometry(0.5, 48, 32); ${names.geo}.scale(${g.scale?.[0] ?? 1}, ${g.scale?.[1] ?? 1}, ${g.scale?.[2] ?? 1}); return ${names.geo}; })()`;
    case 'cylinder': return `new ${T}.CylinderGeometry(${g.radiusTop ?? 0.5}, ${g.radiusBottom ?? 0.5}, ${g.height ?? 1}, ${g.radialSegments ?? 48}, ${g.heightSegments ?? 2})`;
    case 'cone': return `new ${T}.ConeGeometry(${g.radius ?? 0.5}, ${g.height ?? 1}, ${g.radialSegments ?? 48}, ${g.heightSegments ?? 2})`;
    case 'torus': return `new ${T}.TorusGeometry(${g.radius ?? 0.5}, ${g.tube ?? 0.12}, ${g.radialSegments ?? 20}, ${g.tubularSegments ?? 64})`;
    case 'plane-card': return `new ${T}.PlaneGeometry(${g.width ?? 1}, ${g.height ?? 1})`;
    default: return `new ${T}.BoxGeometry(1, 1, 1)`;
  }
}

function generateThreeCode(spec) {
  const fnCreateModel = idCvnss('tạo mô hình');
  const fnCreateMaterial = idCvnss('tạo vật liệu');
  const fnApplyTransform = idCvnss('áp dụng biến đổi');
  const vars = {
    root: idCvnss('nhóm gốc'),
    nodes: idCvnss('các nút'),
    materials: idCvnss('các vật liệu'),
    material: idCvnss('vật liệu'),
    component: idCvnss('thành phần'),
    geometry: idCvnss('hình học'),
    mesh: idCvnss('lưới'),
    parent: idCvnss('nút cha'),
    points: idCvnss('các điểm'),
    shape: idCvnss('hình dáng'),
    index: idCvnss('chỉ số'),
    geo: idCvnss('hình học tạm'),
    spec: idCvnss('đặc tả'),
    transform: idCvnss('biến đổi'),
    position: idCvnss('vị trí'),
    rotation: idCvnss('xoay'),
    scale: idCvnss('tỉ lệ'),
    options: idCvnss('tùy chọn')
  };

  const materialLines = spec.materials.map((m) =>
    `  ${vars.materials}.set(${jsString(m.id)}, ${fnCreateMaterial}(${JSON.stringify(m)}));`
  ).join('\n');

  const componentLines = spec.componentTree.map((c) => {
    if (c.primitive === 'group' || c.geometry?.type === 'group') {
      return `  {\n    const ${vars.component} = ${JSON.stringify(c)};\n    const ${vars.mesh} = new THREE.Group();\n    ${vars.mesh}.name = ${jsString(c.labelCvnss)};\n    ${fnApplyTransform}(${vars.mesh}, ${vars.component}.transform);\n    ${vars.nodes}.set(${jsString(c.id)}, ${vars.mesh});\n  }`;
    }
    const geoCode = geometryCode(c, vars);
    return `  {\n    const ${vars.component} = ${JSON.stringify(c)};\n    const ${vars.geometry} = ${geoCode};\n    const ${vars.mesh} = new THREE.Mesh(${vars.geometry}, (${vars.materials}.get(${jsString(c.materialRef)}) || ${fnCreateMaterial}({ baseColor: '#718096' })).clone());\n    ${vars.mesh}.name = ${jsString(c.labelCvnss)};\n    ${vars.mesh}.castShadow = true;\n    ${vars.mesh}.receiveShadow = true;\n    ${vars.mesh}.userData = { nhanCqn: ${jsString(c.labelCqn)}, nhanCvnss: ${jsString(c.labelCvnss)}, id: ${jsString(c.id)} };\n    ${fnApplyTransform}(${vars.mesh}, ${vars.component}.transform);\n    ${vars.nodes}.set(${jsString(c.id)}, ${vars.mesh});\n  }`;
  }).join('\n\n');

  const parentingLines = spec.componentTree.map((c) => {
    const parentExpr = c.parent ? `${vars.nodes}.get(${jsString(c.parent)})` : vars.root;
    return `  (${parentExpr} || ${vars.root}).add(${vars.nodes}.get(${jsString(c.id)}));`;
  }).join('\n');

  return `import * as THREE from 'three';\n\n/**\n * Sinh tự động từ CVNSS4.0 Canonical Object IR.\n * Mọi hàm, biến và nhãn runtime dùng định danh CVNSS4.0.\n * Tên gốc CQN chỉ được giữ trong userData để kiểm toán.\n */\n\nfunction ${fnCreateMaterial}(${vars.spec}) {\n  return new THREE.MeshStandardMaterial({\n    color: ${vars.spec}.baseColor || '#718096',\n    roughness: Number(${vars.spec}.roughness ?? 0.62),\n    metalness: Number(${vars.spec}.metalness ?? 0.15),\n    side: THREE.DoubleSide\n  });\n}\n\nfunction ${fnApplyTransform}(${vars.mesh}, bilb_doib = {}) {\n  const vij_tri = bilb_doib.position || [0, 0, 0];\n  const xoaj = bilb_doib.rotation || [0, 0, 0];\n  const tiz_lef = bilb_doib.scale || [1, 1, 1];\n  ${vars.mesh}.position.set(...vij_tri);\n  ${vars.mesh}.rotation.set(...xoaj);\n  ${vars.mesh}.scale.set(...tiz_lef);\n}\n\nexport function ${fnCreateModel}(tuyf_chonb = {}) {\n  const ${vars.root} = new THREE.Group();\n  ${vars.root}.name = ${jsString(spec.targetName.cvnss)};\n  const ${vars.nodes} = new Map();\n  const ${vars.materials} = new Map();\n\n${materialLines}\n\n${componentLines}\n\n${parentingLines}\n\n  ${vars.root}.userData = {\n    schema: ${jsString(spec.schema)},\n    targetNameCqn: ${jsString(spec.targetName.cqn)},\n    targetNameCvnss: ${jsString(spec.targetName.cvnss)},\n    sourceImageSha256: ${jsString(spec.sourceImage.sha256)}\n  };\n  return { ${vars.root}, ${vars.nodes}, ${vars.materials} };\n}\n`;
}

function buildChatGptInstruction(spec) {
  const jsonWithoutCode = structuredClone(spec);
  delete jsonWithoutCode.threejsCode;
  delete jsonWithoutCode.chatgptInstruction;
  return `Bạn là chuyên gia Three.js, inverse visual compilation và procedural 3D.\n\nNHIỆM VỤ\n1. Đọc Canonical Object IR JSON bên dưới.\n2. Sinh hoặc cải tiến mô hình Three.js từ componentTree và geometryAst.\n3. Bảo toàn toàn bộ định danh CVNSS4.0 trong cvnssNamingMap; KHÔNG dịch ngược tên hàm, biến, node ID hoặc nhãn runtime sang tiếng Việt/Anh.\n4. Tôn trọng ambiguityRegistry: phần không quan sát được phải ghi rõ là suy luận, không được giả vờ là dữ liệu đo.\n5. Nếu thay đổi cấu trúc, trả về cả JSON đã cập nhật và mã ES module Three.js hoàn chỉnh.\n6. Ưu tiên silhouette, tỷ lệ, hierarchy, material response; sau đó mới thêm chi tiết.\n7. Không xóa sourceImage.sha256, visualEvidence hoặc lịch sử ambiguity.\n\nĐẦU RA MONG MUỐN\n- Khối 1: JSON cập nhật hợp lệ.\n- Khối 2: mã Three.js ES module.\n- Khối 3: bảng ngắn các giả định và độ tin cậy.\n\nCANONICAL OBJECT IR JSON\n${JSON.stringify(jsonWithoutCode, null, 2)}`;
}

function updateOutputs(spec) {
  els.jsonOutput.value = JSON.stringify(spec, null, 2);
  els.codeOutput.value = spec.threejsCode || generateThreeCode(spec);
  els.promptOutput.value = spec.chatgptInstruction || buildChatGptInstruction(spec);

  const auditPayload = {
    converter: CV ? CV.audit() : null,
    selfTest: CV ? CV.selfTest() : null,
    namingPolicy: spec.cvnssNamingPolicy,
    namingMap: spec.cvnssNamingMap
  };
  els.auditOutput.value = JSON.stringify(auditPayload, null, 2);

  els.downloadJsonBtn.disabled = false;
  els.downloadCodeBtn.disabled = false;
  els.rebuildBtn.disabled = false;
  updateMetrics(spec);
}

function updateMetrics(spec) {
  const metrics = els.metrics.querySelectorAll('strong');
  metrics[0].textContent = spec.suitability.verdict;
  metrics[1].textContent = `${Math.round(spec.suitability.confidence * 100)}%`;
  metrics[2].textContent = String(spec.componentTree.length);
  metrics[3].textContent = String(Object.keys(spec.cvnssNamingMap || {}).length);
}

async function runAnalysis() {
  if (!state.image) {
    toast('Hãy chọn một ảnh đối tượng trước.');
    return;
  }
  els.analyzeBtn.disabled = true;
  els.analyzeBtn.textContent = 'Đang phân tích…';
  try {
    const analysis = analyzeImage();
    state.analysis = analysis;
    const spec = makeSpec(analysis);
    state.spec = spec;
    updateOutputs(spec);
    buildPreview(spec);
    toast(`Đã sinh ${spec.componentTree.length} node và Canonical JSON.`);
  } catch (error) {
    console.error(error);
    els.runtimeStatus.textContent = `Lỗi: ${error.message}`;
    toast(`Lỗi phân tích: ${error.message}`);
  } finally {
    els.analyzeBtn.disabled = false;
    els.analyzeBtn.textContent = 'Phân tích ảnh & sinh JSON';
  }
}

function rebuildFromControls() {
  if (!state.analysis) return;
  const spec = makeSpec(state.analysis);
  state.spec = spec;
  updateOutputs(spec);
  buildPreview(spec);
  toast('Đã cập nhật mô hình từ tham số hiện tại.');
}

function importEditedJson() {
  try {
    const spec = JSON.parse(els.jsonOutput.value);
    if (!Array.isArray(spec.componentTree) || !Array.isArray(spec.materials)) throw new Error('JSON thiếu componentTree hoặc materials.');
    if (!spec.targetName) spec.targetName = { cqn: 'đối tượng 3D', cvnss: cvnss('đối tượng 3D'), identifier: idCvnss('đối tượng 3D') };
    spec.threejsCode = generateThreeCode(spec);
    spec.chatgptInstruction = buildChatGptInstruction(spec);
    state.spec = spec;
    updateOutputs(spec);
    buildPreview(spec);
    toast('Đã nạp JSON chỉnh sửa và dựng lại preview.');
  } catch (error) {
    toast(`JSON không hợp lệ: ${error.message}`);
  }
}

function setActiveTab(name) {
  state.activeTab = name;
  document.querySelectorAll('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === name));
  document.querySelectorAll('.codebox').forEach((box) => box.classList.remove('active'));
  const map = { json: els.jsonOutput, code: els.codeOutput, prompt: els.promptOutput, audit: els.auditOutput };
  map[name]?.classList.add('active');
}

async function copyActive() {
  const map = { json: els.jsonOutput, code: els.codeOutput, prompt: els.promptOutput, audit: els.auditOutput };
  const text = map[state.activeTab]?.value || '';
  if (!text) return toast('Tab hiện tại chưa có dữ liệu.');
  await navigator.clipboard.writeText(text);
  toast('Đã sao chép vào clipboard.');
}

function downloadText(text, filename, type = 'text/plain') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFileStem() {
  return idCvnss(state.spec?.targetName?.cqn || 'doi tuong 3D').replace(/_/g, '-');
}

function bindEvents() {
  els.imageInput.addEventListener('change', async () => {
    const file = els.imageInput.files?.[0];
    if (file) await loadImageFromBlob(file, file.name);
  });

  ['dragenter', 'dragover'].forEach((type) => els.dropzone.addEventListener(type, (event) => {
    event.preventDefault();
    els.dropzone.classList.add('drag');
  }));
  ['dragleave', 'drop'].forEach((type) => els.dropzone.addEventListener(type, (event) => {
    event.preventDefault();
    els.dropzone.classList.remove('drag');
  }));
  els.dropzone.addEventListener('drop', async (event) => {
    const file = [...(event.dataTransfer?.files || [])].find((f) => f.type.startsWith('image/'));
    if (file) await loadImageFromBlob(file, file.name);
  });

  els.loadDemoBtn.addEventListener('click', async () => {
    const response = await fetch('./examples/tower-ship-demo.png');
    if (!response.ok) throw new Error('Không tải được ảnh mẫu.');
    await loadImageFromBlob(await response.blob(), 'tower-ship-demo.png');
    els.objectName.value = 'tàu tháp cổ';
  });

  els.depthScale.addEventListener('input', () => {
    els.depthScaleOut.value = Number(els.depthScale.value).toFixed(2);
  });

  els.analyzeBtn.addEventListener('click', runAnalysis);
  els.rebuildBtn.addEventListener('click', rebuildFromControls);
  els.resetViewBtn.addEventListener('click', resetView);
  els.toggleWireBtn.addEventListener('click', () => {
    state.wireframe = !state.wireframe;
    els.toggleWireBtn.textContent = state.wireframe ? 'Tắt wireframe' : 'Wireframe';
    if (state.spec) buildPreview(state.spec);
  });

  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => setActiveTab(tab.dataset.tab)));
  els.copyActiveBtn.addEventListener('click', copyActive);
  els.downloadJsonBtn.addEventListener('click', () => downloadText(els.jsonOutput.value, `${safeFileStem()}.canonical.json`, 'application/json'));
  els.downloadCodeBtn.addEventListener('click', () => downloadText(els.codeOutput.value, `taor-${safeFileStem()}-model.js`, 'text/javascript'));
  els.importEditedJsonBtn.addEventListener('click', importEditedJson);
}

function boot() {
  initCvnssAudit();
  initThree();
  bindEvents();
  setActiveTab('json');
}

boot();
