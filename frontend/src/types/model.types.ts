export interface AIModel {
  id: string;
  modelKey: string;
  name: string;
  version: string;
  framework: string;
  description?: string;
  isActive: boolean;
  isAvailable: boolean;
  mAP50?: number;
  fps?: number;
  dataset?: string;
  inputSize?: string;
  weightsName?: string;
}

export interface ModelPreprocessingConfig {
  inputSize?: number[];
  normalize?: boolean;
  mean?: number[] | null;
  std?: number[] | null;
}

export interface ModelPostprocessingConfig {
  confidenceThreshold?: number;
  iouThreshold?: number;
  maxDetections?: number | null;
}

export interface ModelInputRequirements {
  minWidth?: number;
  minHeight?: number;
  maxFileSizeMb?: number;
}

export interface ModelRuntimeInfo {
  artifactFileName?: string;
  artifactSizeMb?: number;
  sha256?: string;
  format?: string;
  task?: string;
  architecture?: string;
  device?: string;
  dtype?: string;
  totalParameters?: number;
  trainableParameters?: number;
  numLayers?: number;
  confidenceThreshold?: number;
  iouThreshold?: number;
  imageSize?: number;
  maxDetections?: number | null;
  inputShape?: string[];
  classNames?: Record<string, string>;
}

export interface ModelMetadata {
  preprocessing?: ModelPreprocessingConfig;
  postprocessing?: ModelPostprocessingConfig;
  inputRequirements?: ModelInputRequirements;
  inferenceSettings?: Record<string, unknown>;
  training?: Record<string, unknown>;
  bestMetrics?: Record<string, number>;
  runtime?: ModelRuntimeInfo;
}

export interface ModelUsageStats {
  totalRuns: number;
  completedRuns: number;
  failedRuns: number;
  avgLatencyMs?: number | null;
  minLatencyMs?: number | null;
  maxLatencyMs?: number | null;
  avgConfidencePercent?: number | null;
  totalDetections: number;
  positiveRunRatePercent?: number | null;
  lastUsedAt?: string | null;
}

export interface AIModelDetail {
  id: string;
  modelKey: string;
  name: string;
  version: string;
  framework: string;
  description?: string | null;
  artifactPath?: string | null;
  isActive: boolean;
  isAvailable: boolean;
  createdAt: string;
  aiServiceReachable: boolean;
  aiServiceStatus?: string | null;
  aiServiceErrorMessage?: string | null;
  adapterId?: string | null;
  supportedInputFormats: string[];
  classMapping?: Record<string, string> | null;
  metadata?: ModelMetadata | null;
  usageStats: ModelUsageStats;
}
