import { apiClient } from './apiClient';

export type LabelFormatKey = 'yolov5' | 'pascalvoc' | 'supervisely';

export interface DatasetLabelFileItem {
  format: LabelFormatKey;
  formatDisplay: string;
  fileName: string;
  sizeBytes: number;
  isExactMatch: boolean;
  /** Present when loaded from the browser's native folder picker (webkitdirectory) */
  localFile?: File;
}

export interface LabelSearchResponse {
  rootPath: string;
  exists: boolean;
  baseName: string;
  searchTerm?: string;
  exactMatches: DatasetLabelFileItem[];
  items: DatasetLabelFileItem[];
}

export interface LabelContentResponse {
  format: LabelFormatKey;
  fileName: string;
  content: string;
}

const STORAGE_KEY = 'boneai-label-folder-path';

export const stripLabelBaseName = (name: string): string => {
  return name.replace(/\.(png\.json|jpg\.json|jpeg\.json|png|jpg|jpeg|txt|xml|json)$/i, '');
};

export const detectFormatFromFileName = (name: string): LabelFormatKey | null => {
  const lower = name.toLowerCase();
  if (lower.endsWith('.txt')) return 'yolov5';
  if (lower.endsWith('.xml')) return 'pascalvoc';
  if (lower.endsWith('.json') && lower !== 'meta.json') return 'supervisely';
  return null;
};

export const formatDisplayLabel = (fmt: LabelFormatKey): string => {
  if (fmt === 'yolov5') return 'YOLOv5 (.txt)';
  if (fmt === 'pascalvoc') return 'Pascal VOC (.xml)';
  return 'Supervisely (.json)';
};

/**
 * Indexes a FileList from <input type="file" webkitdirectory /> into a fast lookup structure.
 */
export const indexBrowserLabelFolder = (
  fileList: FileList
): { folderName: string; items: DatasetLabelFileItem[]; byBaseName: Map<string, DatasetLabelFileItem[]> } => {
  const items: DatasetLabelFileItem[] = [];
  const byBaseName = new Map<string, DatasetLabelFileItem[]>();
  let folderName = '';

  Array.from(fileList).forEach((file) => {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (!folderName && rel.includes('/')) {
      folderName = rel.split('/')[0];
    }

    const fmt = detectFormatFromFileName(file.name);
    if (!fmt) return;

    const item: DatasetLabelFileItem = {
      format: fmt,
      formatDisplay: formatDisplayLabel(fmt),
      fileName: file.name,
      sizeBytes: file.size,
      isExactMatch: false,
      localFile: file,
    };

    items.push(item);
    const base = stripLabelBaseName(file.name).toLowerCase();
    const list = byBaseName.get(base) || [];
    list.push(item);
    byBaseName.set(base, list);
  });

  return { folderName: folderName || 'Thư mục đã chọn', items, byBaseName };
};

export const labelService = {
  getSavedFolderPath(): string {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem(STORAGE_KEY) || '';
  },

  saveFolderPath(path: string): void {
    if (typeof window === 'undefined') return;
    const trimmed = path.trim();
    if (trimmed) {
      localStorage.setItem(STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  },

  async searchLabels(params: {
    rootPath?: string;
    imageName?: string;
    q?: string;
    format?: 'all' | LabelFormatKey;
    limit?: number;
  }): Promise<LabelSearchResponse> {
    const response = await apiClient.get<LabelSearchResponse>('/labels/search', {
      params,
    });
    return response.data;
  },

  async getLabelContent(
    format: LabelFormatKey,
    fileName: string,
    rootPath?: string
  ): Promise<LabelContentResponse> {
    const response = await apiClient.get<LabelContentResponse>('/labels/content', {
      params: { format, fileName, rootPath },
    });
    return response.data;
  },
};
