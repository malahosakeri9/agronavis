import type * as OrtTypes from 'onnxruntime-web';
import type { DiseaseItem } from './agriculture';

const IMAGENET_MEAN = [0.485, 0.456, 0.406];
const IMAGENET_STD = [0.229, 0.224, 0.225];
const LOW_CONFIDENCE_THRESHOLD = 0.65;

interface ModelMeta {
  num_classes: number;
  mean: number[];
  std: number[];
  classes: DiseaseItem[];
}

let ortModulePromise: Promise<typeof OrtTypes> | null = null;
let sessionPromise: Promise<OrtTypes.InferenceSession> | null = null;
let metaPromise: Promise<ModelMeta> | null = null;

async function getOrt(): Promise<typeof OrtTypes> {
  if (!ortModulePromise) {
    ortModulePromise = import('onnxruntime-web') as Promise<typeof OrtTypes>;
  }
  return ortModulePromise;
}

async function getMeta(): Promise<ModelMeta> {
  if (!metaPromise) {
    metaPromise = fetch('/models/resnet18_plant_86_meta.json').then((r) => {
      if (!r.ok) throw new Error('Failed to load ONNX metadata JSON.');
      return r.json();
    });
  }
  return metaPromise;
}

async function getSession(): Promise<OrtTypes.InferenceSession> {
  if (!sessionPromise) {
    const ort = await getOrt();
    ort.env.wasm.wasmPaths = '/wasm/';
    ort.env.wasm.numThreads = 1;
    sessionPromise = ort.InferenceSession.create('/models/resnet18_plant_86.onnx', {
      executionProviders: ['wasm'],
    });
  }
  return sessionPromise;
}

function softmax(logits: Float32Array): number[] {
  let maxVal = -Infinity;
  for (let i = 0; i < logits.length; i += 1) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }
  const exps = new Array<number>(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i += 1) {
    const val = Math.exp(logits[i] - maxVal);
    exps[i] = val;
    sum += val;
  }
  return exps.map((v) => v / sum);
}

function evaluateClientLeafHeuristic(data: Uint8ClampedArray) {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let greenPixels = 0;
  let amberLeafPixels = 0;
  let skinPixels = 0;
  const n = data.length / 4;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    rSum += r;
    gSum += g;
    bSum += b;

    if (g > r * 0.96 && g > b * 1.04 && 2 * g - r - b > 12) {
      greenPixels += 1;
    } else if (g > b * 1.05 && r > 60 && r >= b * 1.12 && r - b > 18) {
      amberLeafPixels += 1;
    }
    if (r > 95 && g > 40 && b > 20 && r > g && r > b && r - g > 12 && r - b > 20) {
      skinPixels += 1;
    }
  }
  const rMean = rSum / n;
  const gMean = gSum / n;
  const bMean = bSum / n;

  let varianceSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    varianceSum += Math.abs(data[i] - rMean) + Math.abs(data[i + 1] - gMean) + Math.abs(data[i + 2] - bMean);
  }
  const avgDiff = varianceSum / n;
  const isFlatBlank = avgDiff < 8;
  const greenRatio = greenPixels / n;
  const foliageScore = (greenPixels + amberLeafPixels * 0.65) / n;
  const skinRatio = skinPixels / n;

  if (isFlatBlank) {
    return { rejected: true, plantScore: 0.05, nonPlantMaxScore: 0.91 };
  }
  if (skinRatio > 0.12 && skinRatio > greenRatio * 1.5) {
    return { rejected: true, plantScore: 0.06, nonPlantMaxScore: 0.90 };
  }
  if (greenRatio < 0.015 && foliageScore < 0.06) {
    return { rejected: true, plantScore: 0.08, nonPlantMaxScore: 0.88 };
  }
  return {
    rejected: false,
    plantScore: Number(Math.min(0.95, 0.55 + foliageScore * 0.6).toFixed(4)),
    nonPlantMaxScore: 0.09,
  };
}

export async function runOfflineOnnxDiagnosis(imageFile: File) {
  const bitmapUrl = URL.createObjectURL(imageFile);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image in browser.'));
      el.src = bitmapUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 224;
    canvas.height = 224;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, 224, 224);
    const { data } = ctx.getImageData(0, 0, 224, 224);

    // Lightweight offline client-side plant screen notice
    const heuristic = evaluateClientLeafHeuristic(data);
    if (heuristic.rejected) {
      return {
        status: 'rejected' as const,
        error_code: 'NO_CROP_FOUND',
        message: 'No Crop Found',
        detail:
          'Offline client-side plant check detected a non-plant frame (human portrait, object, or low foliage signature). Please capture a clear close-up of a crop leaf.',
        clip_check: {
          method: 'offline_client_heuristic',
          plant_score: heuristic.plantScore,
          non_plant_max_score: heuristic.nonPlantMaxScore,
          rejected: true,
        },
        inference_mode: 'offline_onnx' as const,
      };
    }

    // Stage 4: 224x224 ImageNet mean/std normalization -> NCHW Float32Array
    const pixelCount = 224 * 224;
    const floatData = new Float32Array(3 * pixelCount);
    for (let i = 0; i < pixelCount; i += 1) {
      const r = data[i * 4] / 255.0;
      const g = data[i * 4 + 1] / 255.0;
      const b = data[i * 4 + 2] / 255.0;
      floatData[i] = (r - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
      floatData[pixelCount + i] = (g - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
      floatData[2 * pixelCount + i] = (b - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
    }

    const [ort, session, meta] = await Promise.all([getOrt(), getSession(), getMeta()]);
    const inputTensor = new ort.Tensor('float32', floatData, [1, 3, 224, 224]);
    const outputs = await session.run({ input: inputTensor });
    const logits = outputs.logits.data as Float32Array;
    const probs = softmax(logits);

    const indexed = probs.map((p, idx) => ({ idx, p })).sort((a, b) => b.p - a.p);
    const best = indexed[0];
    const disease = meta.classes[best.idx];
    const confidence = Number(best.p.toFixed(4));
    const lowConfidence = confidence < LOW_CONFIDENCE_THRESHOLD;

    return {
      status: 'diagnosed' as const,
      message: `${disease.crop_name} — ${disease.disease_name}`,
      inference_mode: 'offline_onnx' as const,
      clip_check: {
        method: 'offline_client_heuristic',
        plant_score: heuristic.plantScore,
        non_plant_max_score: heuristic.nonPlantMaxScore,
        rejected: false,
      },
      preprocessing: {
        target_size: [224, 224],
        mean: IMAGENET_MEAN,
        std: IMAGENET_STD,
        tensor_shape: [1, 3, 224, 224],
      },
      prediction: {
        class_index: best.idx,
        class_key: disease.class_key,
        crop_name: disease.crop_name,
        disease_name: disease.disease_name,
        is_healthy: disease.is_healthy,
        severity: disease.severity,
        pathogen_type: disease.pathogen_type,
        confidence,
        low_confidence_warning: lowConfidence,
        confidence_notice: lowConfidence
          ? 'Offline ONNX low confidence (< 65%). Retake in bright daylight or rescan when online for CLIP ViT-B/32 verification.'
          : 'Offline ResNet18 ONNX inference complete. Softmax outputs are decision aids only; confirm before spraying.',
        top_predictions: indexed.slice(0, 3).map(({ idx, p }) => ({
          class_index: idx,
          class_key: meta.classes[idx].class_key,
          crop_name: meta.classes[idx].crop_name,
          disease_name: meta.classes[idx].disease_name,
          confidence: Number(p.toFixed(4)),
        })),
      },
      advisory: {
        symptoms: disease.symptoms,
        treatment: disease.treatment,
        prevention: disease.prevention,
        organic_remedy: disease.organic_remedy,
        chemical_remedy: disease.chemical_remedy,
        disclaimer:
          'Offline ONNX model recognizes 86 trained classes across 19 crops. Sync to cloud when connected.',
      },
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
