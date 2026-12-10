import type { AnalysisRunResultDto, BoundingBoxDto, DetectionItemDto } from '../types/analysis.types';

export interface GroundTruthBox {
  id: string;
  classId: number;
  classLabel: string;
  boundingBox: BoundingBoxDto;
}

export interface ConsensusBox {
  id: string;
  boundingBox: BoundingBoxDto;
  supportingModels: Array<{
    modelKey: string;
    modelName: string;
    confidence: number;
  }>;
  agreementCount: number;
  totalModels: number;
  averageConfidence: number;
  level: 'high' | 'moderate' | 'single';
}

export interface EvaluatedDetection {
  detection: DetectionItemDto;
  status: 'TP' | 'FP';
  bestIoU: number;
  matchedGtId?: string;
}

export interface ModelEvaluationMetrics {
  runId: string;
  modelKey: string;
  modelName: string;
  framework: string;
  status: string;
  processingTimeMs: number | null;
  gtCount: number;
  predictedCount: number;
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  f1Score: number;
  meanIoU: number;
  averageConfidence: number;
  evaluatedDetections: EvaluatedDetection[];
  missedGtIds: string[];
}

export const getModelColor = (modelKey: string): string => {
  const key = modelKey.toLowerCase();
  if (key.includes('yolov8m')) return '#2563eb'; // blue-600
  if (key.includes('yolov8s')) return '#7c3aed'; // violet-600
  if (key.includes('rcnn') || key.includes('faster')) return '#d97706'; // amber-600
  return '#0284c7'; // sky-600
};

export const normalizeConfidence = (score: number): number => {
  return score > 1 ? score / 100 : score;
};

export const computeIoU = (a: BoundingBoxDto, b: BoundingBoxDto): number => {
  const ax1 = a.x;
  const ay1 = a.y;
  const ax2 = a.x + a.width;
  const ay2 = a.y + a.height;

  const bx1 = b.x;
  const by1 = b.y;
  const bx2 = b.x + b.width;
  const by2 = b.y + b.height;

  const ix1 = Math.max(ax1, bx1);
  const iy1 = Math.max(ay1, by1);
  const ix2 = Math.min(ax2, bx2);
  const iy2 = Math.min(ay2, by2);

  const interW = Math.max(0, ix2 - ix1);
  const interH = Math.max(0, iy2 - iy1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;

  const areaA = Math.max(0, a.width) * Math.max(0, a.height);
  const areaB = Math.max(0, b.width) * Math.max(0, b.height);
  const unionArea = areaA + areaB - interArea;
  return unionArea > 0 ? interArea / unionArea : 0;
};

export const GRAZPEDWRI_YOLO_CLASSES: Record<number, string> = {
  0: 'boneanomaly',
  1: 'bonelesion',
  2: 'foreignbody',
  3: 'fracture',
  4: 'metal',
  5: 'periostealreaction',
  6: 'pronatorsign',
  7: 'softtissue',
  8: 'text',
};

export const BINARY_FRACTURE_CLASSES: Record<number, string> = {
  0: 'fracture',
};

export const getLabelClassColor = (classLabel: string): string => {
  switch (classLabel.toLowerCase()) {
    case 'fracture':
      return '#10b981'; // emerald-500 (Ground Truth fracture)
    case 'boneanomaly':
      return '#06b6d4'; // cyan-500
    case 'bonelesion':
      return '#6366f1'; // indigo-500
    case 'foreignbody':
      return '#3b82f6'; // blue-500
    case 'metal':
      return '#eab308'; // yellow-500
    case 'periostealreaction':
      return '#f97316'; // orange-500
    case 'pronatorsign':
      return '#84cc16'; // lime-500
    case 'softtissue':
      return '#a855f7'; // purple-500
    case 'text':
      return '#94a3b8'; // slate-400
    default:
      return '#10b981';
  }
};

/**
 * Parse YOLO .txt label content:
 * Each line: <class_id> <x_center> <y_center> <width> <height> (normalized 0..1)
 */
export const parseYoloLabels = (
  content: string,
  imageWidth: number,
  imageHeight: number,
  classMap: Record<number, string> = GRAZPEDWRI_YOLO_CLASSES
): { boxes: GroundTruthBox[]; errors: string[] } => {
  const boxes: GroundTruthBox[] = [];
  const errors: string[] = [];

  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  lines.forEach((line, idx) => {
    const parts = line.split(/\s+/);
    if (parts.length < 5) {
      errors.push(`Dòng ${idx + 1}: thiếu trường dữ liệu (cần 5 giá trị YOLO).`);
      return;
    }

    const classId = Number.parseInt(parts[0], 10);
    const xc = Number.parseFloat(parts[1]);
    const yc = Number.parseFloat(parts[2]);
    const w = Number.parseFloat(parts[3]);
    const h = Number.parseFloat(parts[4]);

    if (
      Number.isNaN(classId) ||
      Number.isNaN(xc) ||
      Number.isNaN(yc) ||
      Number.isNaN(w) ||
      Number.isNaN(h)
    ) {
      errors.push(`Dòng ${idx + 1}: chứa giá trị không phải số hợp lệ.`);
      return;
    }

    if (w <= 0 || h <= 0 || xc < 0 || xc > 1 || yc < 0 || yc > 1) {
      errors.push(`Dòng ${idx + 1}: tọa độ chuẩn hóa nằm ngoài khoảng [0, 1].`);
      return;
    }

    const pxW = w * imageWidth;
    const pxH = h * imageHeight;
    const pxX = Math.max(0, xc * imageWidth - pxW / 2);
    const pxY = Math.max(0, yc * imageHeight - pxH / 2);

    boxes.push({
      id: `gt-${idx + 1}`,
      classId,
      classLabel: classMap[classId] || `class_${classId}`,
      boundingBox: {
        x: Math.round(pxX * 100) / 100,
        y: Math.round(pxY * 100) / 100,
        width: Math.round(Math.min(pxW, imageWidth - pxX) * 100) / 100,
        height: Math.round(Math.min(pxH, imageHeight - pxY) * 100) / 100,
      },
    });
  });

  return { boxes, errors };
};

/**
 * Parse Pascal VOC .xml annotation content.
 */
export const parsePascalVocXml = (
  xmlContent: string,
  imageWidth: number,
  imageHeight: number
): { boxes: GroundTruthBox[]; errors: string[] } => {
  const boxes: GroundTruthBox[] = [];
  const errors: string[] = [];

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlContent, 'application/xml');
    const parseErr = doc.querySelector('parsererror');
    if (parseErr) {
      return { boxes: [], errors: ['File Pascal VOC XML không đúng cú pháp.'] };
    }

    const objects = Array.from(doc.querySelectorAll('object'));
    objects.forEach((obj, idx) => {
      const name = obj.querySelector('name')?.textContent?.trim() || 'unknown';
      const bnd = obj.querySelector('bndbox');
      if (!bnd) return;

      const xmin = Number.parseFloat(bnd.querySelector('xmin')?.textContent?.trim() || '');
      const ymin = Number.parseFloat(bnd.querySelector('ymin')?.textContent?.trim() || '');
      const xmax = Number.parseFloat(bnd.querySelector('xmax')?.textContent?.trim() || '');
      const ymax = Number.parseFloat(bnd.querySelector('ymax')?.textContent?.trim() || '');

      if ([xmin, ymin, xmax, ymax].some((v) => Number.isNaN(v))) {
        errors.push(`Object #${idx + 1} (${name}): tọa độ bndbox không hợp lệ.`);
        return;
      }

      const x1 = Math.max(0, Math.min(xmin, xmax));
      const y1 = Math.max(0, Math.min(ymin, ymax));
      const x2 = imageWidth > 0 ? Math.min(imageWidth, Math.max(xmin, xmax)) : Math.max(xmin, xmax);
      const y2 = imageHeight > 0 ? Math.min(imageHeight, Math.max(ymin, ymax)) : Math.max(ymin, ymax);
      const w = Math.max(0, x2 - x1);
      const h = Math.max(0, y2 - y1);
      if (w <= 0 || h <= 0) return;

      boxes.push({
        id: `gt-voc-${idx + 1}`,
        classId: idx,
        classLabel: name.toLowerCase(),
        boundingBox: {
          x: Math.round(x1 * 100) / 100,
          y: Math.round(y1 * 100) / 100,
          width: Math.round(w * 100) / 100,
          height: Math.round(h * 100) / 100,
        },
      });
    });
  } catch {
    errors.push('Lỗi khi phân tích file Pascal VOC XML.');
  }

  return { boxes, errors };
};

/**
 * Parse Supervisely .json annotation content (supports rectangle & polygon bounding boxes).
 */
export const parseSuperviselyJson = (
  jsonContent: string,
  imageWidth: number,
  imageHeight: number
): { boxes: GroundTruthBox[]; errors: string[] } => {
  const boxes: GroundTruthBox[] = [];
  const errors: string[] = [];

  try {
    const data = JSON.parse(jsonContent);
    const objects = Array.isArray(data?.objects) ? data.objects : [];

    objects.forEach((obj: { classTitle?: string; geometryType?: string; points?: { exterior?: number[][] } }, idx: number) => {
      const title = (obj.classTitle || 'unknown').trim().toLowerCase();
      // Skip pure axis lines (not bounding box annotations)
      if (title === 'axis' || obj.geometryType === 'line') return;

      const exterior = obj.points?.exterior;
      if (!Array.isArray(exterior) || exterior.length < 2) return;

      const xs = exterior.map((pt) => Number(pt[0])).filter((n) => !Number.isNaN(n));
      const ys = exterior.map((pt) => Number(pt[1])).filter((n) => !Number.isNaN(n));
      if (xs.length < 2 || ys.length < 2) return;

      const x1 = Math.max(0, Math.min(...xs));
      const y1 = Math.max(0, Math.min(...ys));
      const x2 = imageWidth > 0 ? Math.min(imageWidth, Math.max(...xs)) : Math.max(...xs);
      const y2 = imageHeight > 0 ? Math.min(imageHeight, Math.max(...ys)) : Math.max(...ys);
      const w = Math.max(0, x2 - x1);
      const h = Math.max(0, y2 - y1);
      if (w <= 0 || h <= 0) return;

      boxes.push({
        id: `gt-sup-${idx + 1}`,
        classId: idx,
        classLabel: title,
        boundingBox: {
          x: Math.round(x1 * 100) / 100,
          y: Math.round(y1 * 100) / 100,
          width: Math.round(w * 100) / 100,
          height: Math.round(h * 100) / 100,
        },
      });
    });
  } catch {
    errors.push('File Supervisely JSON không đúng cú pháp.');
  }

  return { boxes, errors };
};

/**
 * Unified annotation parser supporting YOLOv5 (.txt), Pascal VOC (.xml), and Supervisely (.json).
 */
export const parseAnnotationFile = (
  fileName: string,
  content: string,
  imageWidth: number,
  imageHeight: number,
  yoloPreset: 'grazpedwri' | 'binary' = 'grazpedwri'
): { boxes: GroundTruthBox[]; errors: string[]; detectedFormat: 'yolov5' | 'pascalvoc' | 'supervisely' } => {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.xml') || content.trim().startsWith('<')) {
    const res = parsePascalVocXml(content, imageWidth, imageHeight);
    return { ...res, detectedFormat: 'pascalvoc' };
  }
  if (lower.endsWith('.json') || content.trim().startsWith('{')) {
    const res = parseSuperviselyJson(content, imageWidth, imageHeight);
    return { ...res, detectedFormat: 'supervisely' };
  }
  const classMap = yoloPreset === 'binary' ? BINARY_FRACTURE_CLASSES : GRAZPEDWRI_YOLO_CLASSES;
  const res = parseYoloLabels(content, imageWidth, imageHeight, classMap);
  return { ...res, detectedFormat: 'yolov5' };
};

/**
 * Evaluate a model run against ground truth boxes using greedy IoU matching
 * (sorted by descending confidence score).
 */
export const evaluateModelAgainstGroundTruth = (
  run: AnalysisRunResultDto,
  gtBoxes: GroundTruthBox[],
  iouThreshold = 0.5,
  confThreshold = 0.25
): ModelEvaluationMetrics => {
  const filtered = (run.detections || [])
    .filter((d) => normalizeConfidence(d.confidenceScore) >= confThreshold)
    .sort((a, b) => normalizeConfidence(b.confidenceScore) - normalizeConfidence(a.confidenceScore));

  const matchedGtSet = new Set<string>();
  const evaluatedDetections: EvaluatedDetection[] = [];
  let tp = 0;
  let fp = 0;
  let iouSum = 0;

  for (const det of filtered) {
    let bestIoU = 0;
    let bestGtId: string | undefined;

    for (const gt of gtBoxes) {
      if (matchedGtSet.has(gt.id)) continue;
      const iou = computeIoU(det.boundingBox, gt.boundingBox);
      if (iou > bestIoU) {
        bestIoU = iou;
        bestGtId = gt.id;
      }
    }

    if (bestGtId && bestIoU >= iouThreshold) {
      matchedGtSet.add(bestGtId);
      tp += 1;
      iouSum += bestIoU;
      evaluatedDetections.push({
        detection: det,
        status: 'TP',
        bestIoU,
        matchedGtId: bestGtId,
      });
    } else {
      fp += 1;
      evaluatedDetections.push({
        detection: det,
        status: 'FP',
        bestIoU,
      });
    }
  }

  const missedGtIds = gtBoxes.filter((g) => !matchedGtSet.has(g.id)).map((g) => g.id);
  const fn = missedGtIds.length;

  const precision = tp + fp > 0 ? tp / (tp + fp) : gtBoxes.length === 0 ? 1 : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : filtered.length === 0 ? 1 : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const meanIoU = tp > 0 ? iouSum / tp : 0;
  const averageConfidence =
    filtered.length > 0
      ? filtered.reduce((acc, d) => acc + normalizeConfidence(d.confidenceScore), 0) /
        filtered.length
      : 0;

  const processingTimeMs =
    run.processingTimeMs ??
    (run.processingTime != null ? Math.round(run.processingTime * 1000) : null);

  return {
    runId: run.runId,
    modelKey: run.model.modelKey,
    modelName: run.model.modelName,
    framework: run.model.framework,
    status: run.status,
    processingTimeMs,
    gtCount: gtBoxes.length,
    predictedCount: filtered.length,
    tp,
    fp,
    fn,
    precision,
    recall,
    f1Score,
    meanIoU,
    averageConfidence,
    evaluatedDetections,
    missedGtIds,
  };
};

/**
 * Multi-Model Consensus / Voting (Weighted Boxes Fusion style clustering)
 * Groups overlapping detections across completed models.
 */
export const computeConsensusBoxes = (
  runs: AnalysisRunResultDto[],
  confThreshold = 0.25,
  iouThreshold = 0.45
): ConsensusBox[] => {
  const completedRuns = runs.filter((r) => r.status === 'Completed');
  const totalModels = completedRuns.length;
  if (totalModels < 2) return [];

  interface Candidate {
    modelKey: string;
    modelName: string;
    confidence: number;
    box: BoundingBoxDto;
  }

  const candidates: Candidate[] = [];
  for (const run of completedRuns) {
    for (const det of run.detections || []) {
      const conf = normalizeConfidence(det.confidenceScore);
      if (conf >= confThreshold) {
        candidates.push({
          modelKey: run.model.modelKey,
          modelName: run.model.modelName,
          confidence: conf,
          box: det.boundingBox,
        });
      }
    }
  }

  candidates.sort((a, b) => b.confidence - a.confidence);

  interface Cluster {
    members: Candidate[];
    fusedBox: BoundingBoxDto;
  }

  const clusters: Cluster[] = [];

  for (const cand of candidates) {
    let bestCluster: Cluster | null = null;
    let bestIoU = 0;

    for (const cluster of clusters) {
      // Avoid merging two boxes from the same model into the same cluster
      if (cluster.members.some((m) => m.modelKey === cand.modelKey)) continue;
      const iou = computeIoU(cand.box, cluster.fusedBox);
      if (iou >= iouThreshold && iou > bestIoU) {
        bestIoU = iou;
        bestCluster = cluster;
      }
    }

    if (bestCluster) {
      bestCluster.members.push(cand);
      const totalWeight = bestCluster.members.reduce((sum, m) => sum + m.confidence, 0);
      const x1 =
        bestCluster.members.reduce((sum, m) => sum + m.box.x * m.confidence, 0) / totalWeight;
      const y1 =
        bestCluster.members.reduce((sum, m) => sum + m.box.y * m.confidence, 0) / totalWeight;
      const x2 =
        bestCluster.members.reduce(
          (sum, m) => sum + (m.box.x + m.box.width) * m.confidence,
          0
        ) / totalWeight;
      const y2 =
        bestCluster.members.reduce(
          (sum, m) => sum + (m.box.y + m.box.height) * m.confidence,
          0
        ) / totalWeight;

      bestCluster.fusedBox = {
        x: Math.round(x1 * 100) / 100,
        y: Math.round(y1 * 100) / 100,
        width: Math.round(Math.max(0, x2 - x1) * 100) / 100,
        height: Math.round(Math.max(0, y2 - y1) * 100) / 100,
      };
    } else {
      clusters.push({
        members: [cand],
        fusedBox: { ...cand.box },
      });
    }
  }

  return clusters
    .map((cluster, idx) => {
      const agreementCount = cluster.members.length;
      const avgConf =
        cluster.members.reduce((sum, m) => sum + m.confidence, 0) / agreementCount;

      let level: 'high' | 'moderate' | 'single' = 'single';
      if (agreementCount === totalModels) {
        level = 'high';
      } else if (agreementCount >= 2) {
        level = 'moderate';
      }

      return {
        id: `consensus-${idx + 1}`,
        boundingBox: cluster.fusedBox,
        supportingModels: cluster.members.map((m) => ({
          modelKey: m.modelKey,
          modelName: m.modelName,
          confidence: m.confidence,
        })),
        agreementCount,
        totalModels,
        averageConfidence: avgConf,
        level,
      };
    })
    .sort((a, b) => b.agreementCount - a.agreementCount || b.averageConfidence - a.averageConfidence);
};

export interface DatasetMapResult {
  modelKey: string;
  modelName: string;
  totalImages: number;
  totalGt: number;
  totalPredictions: number;
  tp: number;
  fp: number;
  fn: number;
  precision: number;
  recall: number;
  f1Score: number;
  map50: number;
  meanIoU: number;
  avgLatencyMs: number;
  fps: number;
  prCurve: Array<{ recall: number; precision: number }>;
}

/**
 * Compute dataset-level AP@IoU (standard all-point interpolated Precision-Recall area)
 * across a batch of images for a given modelKey.
 */
export const computeDatasetBenchmarkMetrics = (
  items: Array<{
    imageId: string;
    gtBoxes: GroundTruthBox[];
    run?: AnalysisRunResultDto;
  }>,
  modelKey: string,
  modelName: string,
  iouThreshold = 0.5,
  confThreshold = 0.25
): DatasetMapResult => {
  interface PredRecord {
    imageId: string;
    confidence: number;
    box: BoundingBoxDto;
  }

  const gtByImage = new Map<string, GroundTruthBox[]>();
  const allPreds: PredRecord[] = [];
  let totalGt = 0;
  let latencySum = 0;
  let latencyCount = 0;

  for (const item of items) {
    gtByImage.set(item.imageId, item.gtBoxes);
    totalGt += item.gtBoxes.length;

    if (item.run && item.run.status === 'Completed') {
      const ms =
        item.run.processingTimeMs ??
        (item.run.processingTime != null ? item.run.processingTime * 1000 : null);
      if (ms != null && ms > 0) {
        latencySum += ms;
        latencyCount += 1;
      }

      for (const det of item.run.detections || []) {
        allPreds.push({
          imageId: item.imageId,
          confidence: normalizeConfidence(det.confidenceScore),
          box: det.boundingBox,
        });
      }
    }
  }

  // Sort ALL predictions descending by confidence for PR curve / AP@50
  allPreds.sort((a, b) => b.confidence - a.confidence);

  const matchedGtPerImage = new Map<string, Set<string>>();
  const prPoints: Array<{ recall: number; precision: number; conf: number }> = [];
  let cumTp = 0;
  let cumFp = 0;
  let tpAtConf = 0;
  let fpAtConf = 0;
  let iouSumAtConf = 0;

  for (const pred of allPreds) {
    const gts = gtByImage.get(pred.imageId) || [];
    let matchedSet = matchedGtPerImage.get(pred.imageId);
    if (!matchedSet) {
      matchedSet = new Set<string>();
      matchedGtPerImage.set(pred.imageId, matchedSet);
    }

    let bestIoU = 0;
    let bestGtId: string | undefined;
    for (const gt of gts) {
      if (matchedSet.has(gt.id)) continue;
      const iou = computeIoU(pred.box, gt.boundingBox);
      if (iou > bestIoU) {
        bestIoU = iou;
        bestGtId = gt.id;
      }
    }

    const isTp = Boolean(bestGtId && bestIoU >= iouThreshold);
    if (isTp && bestGtId) {
      matchedSet.add(bestGtId);
      cumTp += 1;
      if (pred.confidence >= confThreshold) {
        tpAtConf += 1;
        iouSumAtConf += bestIoU;
      }
    } else {
      cumFp += 1;
      if (pred.confidence >= confThreshold) {
        fpAtConf += 1;
      }
    }

    const p = cumTp + cumFp > 0 ? cumTp / (cumTp + cumFp) : 0;
    const r = totalGt > 0 ? cumTp / totalGt : 0;
    prPoints.push({ recall: r, precision: p, conf: pred.confidence });
  }

  // All-point interpolated AP (VOC2010+ / COCO style)
  let ap = 0;
  const prCurve: Array<{ recall: number; precision: number }> = [];
  if (totalGt > 0 && prPoints.length > 0) {
    const mrec = [0, ...prPoints.map((p) => p.recall), 1];
    const mpre = [0, ...prPoints.map((p) => p.precision), 0];

    for (let i = mpre.length - 2; i >= 0; i -= 1) {
      mpre[i] = Math.max(mpre[i], mpre[i + 1]);
    }

    for (let i = 1; i < mrec.length; i -= -1) {
      if (mrec[i] !== mrec[i - 1]) {
        ap += (mrec[i] - mrec[i - 1]) * mpre[i];
      }
    }

    // Sample 11 clean points (0.0 .. 1.0) for charting
    for (let step = 0; step <= 10; step += 1) {
      const targetR = step / 10;
      let maxP = 0;
      for (let i = 0; i < prPoints.length; i += 1) {
        if (prPoints[i].recall >= targetR) {
          maxP = Math.max(maxP, mpre[i + 1]);
        }
      }
      prCurve.push({
        recall: Math.round(targetR * 100),
        precision: Math.round(maxP * 1000) / 10,
      });
    }
  }

  const fnAtConf = Math.max(0, totalGt - tpAtConf);
  const precision = tpAtConf + fpAtConf > 0 ? tpAtConf / (tpAtConf + fpAtConf) : 0;
  const recall = totalGt > 0 ? tpAtConf / totalGt : 0;
  const f1Score = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const meanIoU = tpAtConf > 0 ? iouSumAtConf / tpAtConf : 0;
  const avgLatencyMs = latencyCount > 0 ? Math.round((latencySum / latencyCount) * 10) / 10 : 0;
  const fps = avgLatencyMs > 0 ? Math.round((1000 / avgLatencyMs) * 10) / 10 : 0;

  return {
    modelKey,
    modelName,
    totalImages: items.length,
    totalGt,
    totalPredictions: tpAtConf + fpAtConf,
    tp: tpAtConf,
    fp: fpAtConf,
    fn: fnAtConf,
    precision,
    recall,
    f1Score,
    map50: ap,
    meanIoU,
    avgLatencyMs,
    fps,
    prCurve,
  };
};

