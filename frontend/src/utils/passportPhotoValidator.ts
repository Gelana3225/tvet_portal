import {
  FaceLandmarker,
  FilesetResolver,
  type Category,
  type NormalizedLandmark,
} from '@mediapipe/tasks-vision';

interface LandmarkConnection {
  start: number;
  end: number;
}

export type PassportCheckKey =
  | 'face_framing'
  | 'straight_head'
  | 'neutral_expression'
  | 'clear_eyes'
  | 'plain_background';

export interface PassportCheckItem {
  key: PassportCheckKey;
  label: string;
  passed: boolean;
  detail: string;
}

export interface PassportValidationResult {
  valid: boolean;
  checks: PassportCheckItem[];
  errors: string[];
  primaryError: string;
}

const WASM_BASE_PATH = '/mediapipe/wasm';
const MODEL_ASSET_PATH = '/mediapipe/face_landmarker.task';

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

function getUniqueIndices(connections: ReadonlyArray<LandmarkConnection>): number[] {
  const set = new Set<number>();
  for (const c of connections) {
    set.add(c.start);
    set.add(c.end);
  }
  return Array.from(set);
}

const FACE_OVAL_INDICES = getUniqueIndices(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL);
const LEFT_EYE_INDICES = getUniqueIndices(FaceLandmarker.FACE_LANDMARKS_LEFT_EYE);
const RIGHT_EYE_INDICES = getUniqueIndices(FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE);
const LIPS_INDICES = getUniqueIndices(FaceLandmarker.FACE_LANDMARKS_LIPS);

async function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(WASM_BASE_PATH);
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_ASSET_PATH,
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        numFaces: 2,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: false,
      });
    })().catch((err) => {
      landmarkerPromise = null;
      throw err;
    });
  }
  return landmarkerPromise;
}

/**
 * Optionally pre-load MediaPipe WASM and model assets in the background.
 */
export function preloadPassportValidator(): void {
  void getFaceLandmarker().catch(() => {});
}

interface LandmarkBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

function measureBounds(landmarks: NormalizedLandmark[], indices: number[]): LandmarkBounds {
  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  let sumX = 0;
  let sumY = 0;
  let count = 0;

  for (const idx of indices) {
    const pt = landmarks[idx];
    if (!pt) continue;
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
    sumX += pt.x;
    sumY += pt.y;
    count++;
  }

  const width = Math.max(0, maxX - minX);
  const height = Math.max(0, maxY - minY);
  return {
    minX,
    maxX,
    minY,
    maxY,
    centerX: count > 0 ? sumX / count : (minX + maxX) / 2,
    centerY: count > 0 ? sumY / count : (minY + maxY) / 2,
    width,
    height,
  };
}

function getBlendshapeScore(categories: Category[] | undefined, name: string): number {
  if (!categories) return 0;
  const hit = categories.find((c) => c.categoryName === name);
  return hit ? hit.score : 0;
}

function sampleRegionLumaStats(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  x0Norm: number,
  y0Norm: number,
  x1Norm: number,
  y1Norm: number
): { mean: number; p15: number; p85: number; count: number } {
  const x0 = Math.max(0, Math.floor(x0Norm * imgW));
  const x1 = Math.min(imgW - 1, Math.ceil(x1Norm * imgW));
  const y0 = Math.max(0, Math.floor(y0Norm * imgH));
  const y1 = Math.min(imgH - 1, Math.ceil(y1Norm * imgH));

  const lumas: number[] = [];
  let sum = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = (y * imgW + x) * 4;
      const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      lumas.push(luma);
      sum += luma;
    }
  }

  if (lumas.length === 0) {
    return { mean: 128, p15: 128, p85: 128, count: 0 };
  }

  lumas.sort((a, b) => a - b);
  const p15 = lumas[Math.floor((lumas.length - 1) * 0.15)];
  const p85 = lumas[Math.floor((lumas.length - 1) * 0.85)];
  return { mean: sum / lumas.length, p15, p85, count: lumas.length };
}

function checkEyesAndLighting(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  face: LandmarkBounds,
  leftEye: LandmarkBounds,
  rightEye: LandmarkBounds
): { ok: boolean; detail: string } {
  const faceStats = sampleRegionLumaStats(
    data,
    imgW,
    imgH,
    face.minX + face.width * 0.15,
    face.minY + face.height * 0.15,
    face.maxX - face.width * 0.15,
    face.maxY - face.height * 0.15
  );

  if (faceStats.count > 0 && faceStats.mean < 38) {
    return {
      ok: false,
      detail: 'Face lighting is too dark. Use even front lighting so facial features are clear.',
    };
  }
  if (faceStats.count > 0 && faceStats.mean > 246 && faceStats.p85 - faceStats.p15 < 18) {
    return {
      ok: false,
      detail: 'Photo is overexposed or washed out. Avoid harsh glare or bright flash.',
    };
  }

  const eyeChecks = [
    { eye: leftEye, label: 'Left eye' },
    { eye: rightEye, label: 'Right eye' },
  ];

  for (const { eye } of eyeChecks) {
    const padX = Math.max(eye.width * 0.25, 0.01);
    const padY = Math.max(eye.height * 0.5, 0.008);
    const eyeStats = sampleRegionLumaStats(
      data,
      imgW,
      imgH,
      eye.minX - padX,
      eye.minY - padY,
      eye.maxX + padX,
      eye.maxY + padY
    );
    // Sample upper cheek directly below the eye as local skin tone reference
    const cheekStats = sampleRegionLumaStats(
      data,
      imgW,
      imgH,
      eye.centerX - eye.width * 0.45,
      eye.maxY + face.height * 0.04,
      eye.centerX + eye.width * 0.45,
      eye.maxY + face.height * 0.13
    );

    if (eyeStats.count >= 12 && cheekStats.count >= 12 && cheekStats.mean > 65) {
      const darkRatio = eyeStats.mean / cheekStats.mean;
      const contrast = eyeStats.p85 - eyeStats.p15;
      // Dark/tinted sunglasses darken the whole eye socket and flatten sclera contrast
      if (darkRatio < 0.5 && contrast < 36) {
        return {
          ok: false,
          detail: 'Tinted glasses or heavy shadow over your eyes detected. Remove dark glasses so eyes are clearly visible.',
        };
      }
      if (eyeStats.p85 < 52 && cheekStats.mean > 85) {
        return {
          ok: false,
          detail: 'Sunglasses or obscured eyes detected. Eyes must be clearly visible.',
        };
      }
    }
  }

  return { ok: true, detail: 'Both eyes are open and clearly visible.' };
}

function checkPlainBackground(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  face: LandmarkBounds
): { ok: boolean; detail: string } {
  // Generous person exclusion zone (head + hair + shoulders) so hair/hijab/jacket never counts as background
  const headCenterX = face.centerX;
  const headCenterY = face.centerY - face.height * 0.08;
  const headRx = Math.max(face.width * 0.92, 0.22);
  const headRy = Math.max(face.height * 0.95, 0.25);

  const shoulderTopY = face.maxY - face.height * 0.08;
  const shoulderHalfW = Math.max(face.width * 1.55, 0.38);

  const isBackgroundPixel = (nx: number, ny: number): boolean => {
    const dx = (nx - headCenterX) / headRx;
    const dy = (ny - headCenterY) / headRy;
    if (dx * dx + dy * dy <= 1.0) return false;
    if (ny >= shoulderTopY && Math.abs(nx - headCenterX) <= shoulderHalfW) return false;
    return true;
  };

  // Sample grid across canvas (stride 2px keeps cost < 2ms on 480x600)
  const stride = Math.max(2, Math.floor(imgW / 160));
  const bgMask = new Uint8Array(imgW * imgH);

  let count = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  let topSum = 0;
  let topCount = 0;
  let leftSum = 0;
  let leftCount = 0;
  let rightSum = 0;
  let rightCount = 0;

  for (let y = 4; y < imgH - 4; y += stride) {
    const ny = y / imgH;
    for (let x = 4; x < imgW - 4; x += stride) {
      const nx = x / imgW;
      if (!isBackgroundPixel(nx, ny)) continue;

      const idx = (y * imgW + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      bgMask[y * imgW + x] = 1;
      sumR += r;
      sumG += g;
      sumB += b;
      count++;

      if (ny < 0.25) {
        topSum += luma;
        topCount++;
      } else if (nx < 0.45) {
        leftSum += luma;
        leftCount++;
      } else {
        rightSum += luma;
        rightCount++;
      }
    }
  }

  if (count < 120) {
    return {
      ok: true,
      detail: 'Background area minimal inside crop frame.',
    };
  }

  const meanR = sumR / count;
  const meanG = sumG / count;
  const meanB = sumB / count;

  let varSum = 0;
  let edgePairs = 0;
  let edgeHits = 0;

  for (let y = 4; y < imgH - 4 - stride; y += stride) {
    for (let x = 4; x < imgW - 4 - stride; x += stride) {
      const mIdx = y * imgW + x;
      if (!bgMask[mIdx]) continue;

      const i = mIdx * 4;
      const dR = data[i] - meanR;
      const dG = data[i + 1] - meanG;
      const dB = data[i + 2] - meanB;
      varSum += (dR * dR + dG * dG + dB * dB) / 3;

      // Horizontal gradient check against neighboring background sample
      if (bgMask[y * imgW + (x + stride)]) {
        const j = (y * imgW + (x + stride)) * 4;
        const diff =
          (Math.abs(data[i] - data[j]) +
            Math.abs(data[i + 1] - data[j + 1]) +
            Math.abs(data[i + 2] - data[j + 2])) /
          3;
        edgePairs++;
        if (diff > 18) edgeHits++;
      }

      // Vertical gradient check against neighboring background sample
      if (bgMask[(y + stride) * imgW + x]) {
        const j = ((y + stride) * imgW + x) * 4;
        const diff =
          (Math.abs(data[i] - data[j]) +
            Math.abs(data[i + 1] - data[j + 1]) +
            Math.abs(data[i + 2] - data[j + 2])) /
          3;
        edgePairs++;
        if (diff > 18) edgeHits++;
      }
    }
  }

  const bgStdDev = Math.sqrt(varSum / count);
  const edgeRatio = edgePairs > 0 ? edgeHits / edgePairs : 0;

  const zoneMeans: number[] = [];
  if (topCount >= 20) zoneMeans.push(topSum / topCount);
  if (leftCount >= 20) zoneMeans.push(leftSum / leftCount);
  if (rightCount >= 20) zoneMeans.push(rightSum / rightCount);
  const zoneDelta =
    zoneMeans.length >= 2 ? Math.max(...zoneMeans) - Math.min(...zoneMeans) : 0;

  if (bgStdDev > 20 || edgeRatio > 0.09 || zoneDelta > 36) {
    return {
      ok: false,
      detail:
        'Busy or outdoor background detected. Use a photo taken in front of a plain, solid light-colored background.',
    };
  }

  return { ok: true, detail: 'Plain uniform background.' };
}

/**
 * Run MediaPipe Face Landmarker + pixel checks on a rendered canvas (e.g. 480x600 passport frame).
 */
export async function validatePassportCanvas(
  canvas: HTMLCanvasElement
): Promise<PassportValidationResult> {
  const landmarker = await getFaceLandmarker();
  const result = landmarker.detect(canvas);
  const faces = result.faceLandmarks ?? [];

  if (faces.length === 0) {
    const err =
      'No clear human face detected. Please choose a front-facing close-up passport photograph.';
    const checks: PassportCheckItem[] = [
      { key: 'face_framing', label: 'Close-up face centered', passed: false, detail: err },
      { key: 'straight_head', label: 'Straight & front-facing', passed: false, detail: 'Waiting for face detection.' },
      { key: 'neutral_expression', label: 'Neutral expression', passed: false, detail: 'Waiting for face detection.' },
      { key: 'clear_eyes', label: 'Eyes open & clear', passed: false, detail: 'Waiting for face detection.' },
      { key: 'plain_background', label: 'Plain background', passed: false, detail: 'Waiting for face detection.' },
    ];
    return { valid: false, checks, errors: [err], primaryError: err };
  }

  if (faces.length > 1) {
    const err =
      'Multiple faces detected. Passport photos must show only the single applicant.';
    const checks: PassportCheckItem[] = [
      { key: 'face_framing', label: 'Close-up face centered', passed: false, detail: err },
      { key: 'straight_head', label: 'Straight & front-facing', passed: false, detail: 'Only one person allowed.' },
      { key: 'neutral_expression', label: 'Neutral expression', passed: false, detail: 'Only one person allowed.' },
      { key: 'clear_eyes', label: 'Eyes open & clear', passed: false, detail: 'Only one person allowed.' },
      { key: 'plain_background', label: 'Plain background', passed: false, detail: 'Only one person allowed.' },
    ];
    return { valid: false, checks, errors: [err], primaryError: err };
  }

  const landmarks = faces[0];
  const blendshapes = result.faceBlendshapes?.[0]?.categories;

  const faceBounds = measureBounds(landmarks, FACE_OVAL_INDICES);
  const leftEyeBounds = measureBounds(landmarks, LEFT_EYE_INDICES);
  const rightEyeBounds = measureBounds(landmarks, RIGHT_EYE_INDICES);
  const lipsBounds = measureBounds(landmarks, LIPS_INDICES);

  const imgW = canvas.width;
  const imgH = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx ? ctx.getImageData(0, 0, imgW, imgH).data : null;

  // 1. Face framing / close-up size & centering
  let framingOk = true;
  let framingDetail = 'Head is properly framed inside the passport oval.';

  if (faceBounds.height < 0.25) {
    framingOk = false;
    framingDetail =
      'Subject is too far away (full or half-body shot detected). Please upload a close-up head-and-shoulders photo.';
  } else if (faceBounds.height > 0.78 || faceBounds.width > 0.78) {
    framingOk = false;
    framingDetail =
      'Face is too close to the camera. Leave comfortable space around your head and shoulders.';
  } else if (
    faceBounds.minY < 0.03 ||
    faceBounds.maxY > 0.95 ||
    faceBounds.minX < 0.05 ||
    faceBounds.maxX > 0.95
  ) {
    framingOk = false;
    framingDetail =
      'Part of your head or chin is cut off near the edge. Please choose an uncropped centered portrait.';
  } else if (
    Math.abs(faceBounds.centerX - 0.5) > 0.16 ||
    faceBounds.centerY < 0.24 ||
    faceBounds.centerY > 0.7
  ) {
    framingOk = false;
    framingDetail = 'Please upload a photo with your face centered cleanly in the frame.';
  }

  // 2. Straight head & front-facing check (roll tilt + horizontal yaw symmetry + upright check)
  let straightOk = true;
  let straightDetail = 'Head is straight and facing forward.';

  const dxEyes = (leftEyeBounds.centerX - rightEyeBounds.centerX) * imgW;
  const dyEyes = (leftEyeBounds.centerY - rightEyeBounds.centerY) * imgH;
  const rollDeg =
    Math.atan2(Math.abs(dyEyes), Math.max(Math.abs(dxEyes), 0.001)) * (180 / Math.PI);

  const eyeMidX = (leftEyeBounds.centerX + rightEyeBounds.centerX) / 2;
  const eyeMidY = (leftEyeBounds.centerY + rightEyeBounds.centerY) / 2;
  const distToLeftEdge = Math.max(0, eyeMidX - faceBounds.minX);
  const distToRightEdge = Math.max(0, faceBounds.maxX - eyeMidX);
  const yawAsymmetry =
    Math.abs(distToLeftEdge - distToRightEdge) / Math.max(faceBounds.width, 0.01);

  if (lipsBounds.centerY <= eyeMidY) {
    straightOk = false;
    straightDetail = 'Image orientation looks upside down or invalid. Keep head upright.';
  } else if (rollDeg > 8.5) {
    straightOk = false;
    straightDetail = `Keep your head straight and level (head tilted by ${rollDeg.toFixed(1)}°).`;
  } else if (yawAsymmetry > 0.26) {
    straightOk = false;
    straightDetail = 'Look directly at the camera (side-turned head detected).';
  }

  // 3. Neutral facial expression
  let neutralOk = true;
  let neutralDetail = 'Neutral facial expression.';

  const smileScore =
    (getBlendshapeScore(blendshapes, 'mouthSmileLeft') +
      getBlendshapeScore(blendshapes, 'mouthSmileRight')) /
    2;
  const jawOpenScore = getBlendshapeScore(blendshapes, 'jawOpen');

  if (smileScore > 0.45 || jawOpenScore > 0.3) {
    neutralOk = false;
    neutralDetail =
      'Keep a neutral expression with your mouth closed (do not smile or open mouth).';
  }

  // 4. Eyes open, clear & free of dark sunglasses / severe underexposure
  let eyesOk = true;
  let eyesDetail = 'Both eyes are open and clearly visible.';

  const eyeBlinkLeft = getBlendshapeScore(blendshapes, 'eyeBlinkLeft');
  const eyeBlinkRight = getBlendshapeScore(blendshapes, 'eyeBlinkRight');

  if (eyeBlinkLeft > 0.65 || eyeBlinkRight > 0.65) {
    eyesOk = false;
    eyesDetail = 'Keep both eyes open and looking at the camera.';
  } else if (imgData) {
    const pixelEyeCheck = checkEyesAndLighting(
      imgData,
      imgW,
      imgH,
      faceBounds,
      leftEyeBounds,
      rightEyeBounds
    );
    eyesOk = pixelEyeCheck.ok;
    eyesDetail = pixelEyeCheck.detail;
  }

  // 5. Plain background uniformity
  let bgOk = true;
  let bgDetail = 'Plain uniform background.';
  if (imgData) {
    const bgResult = checkPlainBackground(imgData, imgW, imgH, faceBounds);
    bgOk = bgResult.ok;
    bgDetail = bgResult.detail;
  }

  const checks: PassportCheckItem[] = [
    {
      key: 'face_framing',
      label: 'Close-up face centered',
      passed: framingOk,
      detail: framingDetail,
    },
    {
      key: 'straight_head',
      label: 'Straight & front-facing',
      passed: straightOk,
      detail: straightDetail,
    },
    {
      key: 'neutral_expression',
      label: 'Neutral expression',
      passed: neutralOk,
      detail: neutralDetail,
    },
    {
      key: 'clear_eyes',
      label: 'Eyes open & clear',
      passed: eyesOk,
      detail: eyesDetail,
    },
    {
      key: 'plain_background',
      label: 'Plain background',
      passed: bgOk,
      detail: bgDetail,
    },
  ];

  const errors = checks.filter((c) => !c.passed).map((c) => c.detail);
  return {
    valid: errors.length === 0,
    checks,
    errors,
    primaryError: errors[0] || '',
  };
}

/**
 * Validate a standalone image File before uploading (used on direct/legacy upload flows).
 */
export async function validatePassportPhotoFile(file: File): Promise<PassportValidationResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const imageEl = new Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = () => reject(new Error('Could not read the selected image file.'));
      imageEl.src = objectUrl;
    });

    const maxSide = 600;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for photo validation.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    return await validatePassportCanvas(canvas);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
