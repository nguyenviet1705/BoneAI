import { jsPDF } from 'jspdf';
import type { AnalysisResultDto, DetectionItemDto } from '../types/analysis.types';
import {
  computeConsensusBoxes,
  getModelColor,
  normalizeConfidence,
} from './detectionUtils';

const stripVietnameseDiacritics = (str: string): string => {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
};

const loadImageElement = (url: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = url;
  });
};

const renderAnnotatedCanvasDataUrl = (
  img: HTMLImageElement,
  detections: DetectionItemDto[],
  color: string
): string => {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || 640;
  canvas.height = img.naturalHeight || 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const lineW = Math.max(2, Math.round(canvas.width / 220));
  const fontSize = Math.max(14, Math.round(canvas.width / 38));
  ctx.font = `bold ${fontSize}px sans-serif`;

  for (const det of detections) {
    const { x, y, width, height } = det.boundingBox;
    const conf = (normalizeConfidence(det.confidenceScore) * 100).toFixed(1);
    const label = `${det.classLabel || 'fracture'} ${conf}%`;

    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.strokeRect(x, y, width, height);

    ctx.fillStyle = color;
    const textW = ctx.measureText(label).width + 10;
    const textH = fontSize + 8;
    const labelY = y - textH > 0 ? y - textH : y;
    ctx.fillRect(x, labelY, textW, textH);

    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + 5, labelY + fontSize + 1);
  }

  return canvas.toDataURL('image/jpeg', 0.92);
};

export const generateClinicalPdfReport = async (
  analysis: AnalysisResultDto,
  originalImageUrl: string,
  activeRunId: string,
  confThreshold = 0.25
): Promise<void> => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 16;

  // Header Banner
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('BoneAI - Clinical X-Ray Analysis Report', margin, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Generated: ${new Date().toLocaleString('en-GB')}  |  Analysis ID: ${analysis.analysisId}`,
    margin,
    21
  );

  y = 36;

  // Session Metadata Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, pageW - margin * 2, 22, 3, 3, 'FD');
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('Case Information', margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const safeFileName = stripVietnameseDiacritics(
    analysis.originalImage?.fileName || `xray_${analysis.imageId.slice(0, 8)}`
  );
  doc.text(`Image File: ${safeFileName}`, margin + 4, y + 12);
  doc.text(`Mode: ${analysis.mode}   |   Status: ${analysis.overallStatus}`, margin + 4, y + 17.5);
  doc.text(
    `Confidence Filter: >= ${Math.round(confThreshold * 100)}%   |   Models Evaluated: ${analysis.runs.length}`,
    pageW / 2,
    y + 12
  );
  doc.text(
    `Created At: ${new Date(analysis.createdAt).toLocaleString('en-GB')}`,
    pageW / 2,
    y + 17.5
  );

  y += 28;

  // Active run & images
  const activeRun =
    analysis.runs.find((r) => r.runId === activeRunId) || analysis.runs[0];
  const filteredDets = (activeRun?.detections || []).filter(
    (d) => normalizeConfidence(d.confidenceScore) >= confThreshold
  );

  try {
    const imgEl = await loadImageElement(originalImageUrl);
    const origCanvas = document.createElement('canvas');
    origCanvas.width = imgEl.naturalWidth || 640;
    origCanvas.height = imgEl.naturalHeight || 640;
    const octx = origCanvas.getContext('2d');
    octx?.drawImage(imgEl, 0, 0);
    const origDataUrl = origCanvas.toDataURL('image/jpeg', 0.9);
    const annotatedDataUrl = renderAnnotatedCanvasDataUrl(
      imgEl,
      filteredDets,
      getModelColor(activeRun?.model?.modelKey || 'yolov8m')
    );

    const imgBoxW = (pageW - margin * 2 - 6) / 2;
    const aspect = (imgEl.naturalHeight || 640) / (imgEl.naturalWidth || 640);
    const imgBoxH = Math.min(72, Math.max(48, imgBoxW * aspect));

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text('Original X-Ray', margin, y);
    doc.text(
      `AI Detection (${activeRun?.model?.modelKey || 'AI'} - ${filteredDets.length} regions)`,
      margin + imgBoxW + 6,
      y
    );
    y += 3;

    doc.addImage(origDataUrl, 'JPEG', margin, y, imgBoxW, imgBoxH);
    doc.addImage(annotatedDataUrl, 'JPEG', margin + imgBoxW + 6, y, imgBoxW, imgBoxH);
    y += imgBoxH + 8;
  } catch {
    doc.setFontSize(8.5);
    doc.setTextColor(180, 83, 9);
    doc.text('(Image preview could not be embedded due to cross-origin restrictions.)', margin, y);
    y += 8;
  }

  // Model Comparison Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Model Comparison Summary', margin, y);
  y += 5;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageW - margin * 2, 7, 'F');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Model', margin + 3, y + 4.8);
  doc.text('Framework', margin + 52, y + 4.8);
  doc.text('Detections', margin + 90, y + 4.8);
  doc.text('Avg Confidence', margin + 118, y + 4.8);
  doc.text('Latency (ms)', margin + 154, y + 4.8);
  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  for (const run of analysis.runs) {
    const dets = (run.detections || []).filter(
      (d) => normalizeConfidence(d.confidenceScore) >= confThreshold
    );
    const avgConf =
      dets.length > 0
        ? `${(
            (dets.reduce((s, d) => s + normalizeConfidence(d.confidenceScore), 0) / dets.length) *
            100
          ).toFixed(1)}%`
        : '0%';
    const ms =
      run.processingTimeMs != null
        ? `${run.processingTimeMs} ms`
        : run.processingTime != null
        ? `${Math.round(run.processingTime * 1000)} ms`
        : '-';

    doc.text(stripVietnameseDiacritics(run.model.modelKey), margin + 3, y + 4.5);
    doc.text(stripVietnameseDiacritics(run.model.framework), margin + 52, y + 4.5);
    doc.text(String(dets.length), margin + 95, y + 4.5);
    doc.text(avgConf, margin + 122, y + 4.5);
    doc.text(ms, margin + 156, y + 4.5);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 6.5, pageW - margin, y + 6.5);
    y += 7;
  }

  y += 5;

  // Consensus Summary (if >= 2 models)
  if (analysis.runs.length >= 2) {
    const consensus = computeConsensusBoxes(analysis.runs, confThreshold, 0.45);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(`Multi-Model Consensus Findings (${consensus.length} clusters)`, margin, y);
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    if (consensus.length === 0) {
      doc.text('No fracture region detected across models at the current confidence threshold.', margin + 2, y);
      y += 6;
    } else {
      consensus.slice(0, 6).forEach((c, idx) => {
        const levelText =
          c.level === 'high'
            ? 'HIGH CONSENSUS'
            : c.level === 'moderate'
            ? 'MODERATE CONSENSUS'
            : 'SINGLE MODEL ONLY';
        const modelsStr = c.supportingModels
          .map((m) => `${m.modelKey} (${(m.confidence * 100).toFixed(0)}%)`)
          .join(', ');
        doc.text(
          `#${idx + 1} [${levelText}] ${c.agreementCount}/${c.totalModels} models | Avg Conf: ${(
            c.averageConfidence * 100
          ).toFixed(1)}% | Box: [${Math.round(c.boundingBox.x)}, ${Math.round(
            c.boundingBox.y
          )}, ${Math.round(c.boundingBox.width)}, ${Math.round(c.boundingBox.height)}]`,
          margin + 2,
          y
        );
        y += 4.2;
        doc.setTextColor(100, 116, 139);
        doc.text(`   Supporting models: ${modelsStr}`, margin + 2, y);
        doc.setTextColor(30, 41, 59);
        y += 5.2;
      });
    }
    y += 3;
  }

  // Detected Bounding Boxes Table (active run)
  if (y < 245) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `Detected Regions - ${activeRun?.model?.modelKey || 'AI'} (${filteredDets.length})`,
      margin,
      y
    );
    y += 5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    if (filteredDets.length === 0) {
      doc.text('No suspicious fracture regions detected above threshold.', margin + 2, y);
    } else {
      filteredDets.slice(0, 8).forEach((d, idx) => {
        const conf = (normalizeConfidence(d.confidenceScore) * 100).toFixed(1);
        doc.text(
          `${idx + 1}. Class: ${d.classLabel}  |  Confidence: ${conf}%  |  BBox (x, y, w, h): [${Math.round(
            d.boundingBox.x
          )}, ${Math.round(d.boundingBox.y)}, ${Math.round(d.boundingBox.width)}, ${Math.round(
            d.boundingBox.height
          )}]`,
          margin + 2,
          y
        );
        y += 4.8;
      });
    }
  }

  // Medical Disclaimer Footer
  const footerY = doc.internal.pageSize.getHeight() - 14;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, footerY - 4, pageW - margin, footerY - 4);
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'MEDICAL DISCLAIMER: AI outputs are intended strictly for clinical decision support and research evaluation. They do not replace professional diagnosis by a qualified radiologist or physician.',
    margin,
    footerY,
    { maxWidth: pageW - margin * 2 }
  );

  doc.save(`BoneAI_Report_${analysis.analysisId.slice(0, 8)}.pdf`);
};
