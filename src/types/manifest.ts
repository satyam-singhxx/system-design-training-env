export interface SourceGitInfo {
  remoteUrl: string;
  commitSha: string;
  commitDate: string;
  commitSubject: string;
  workingTreeClean: boolean;
}

export interface SourceInfo {
  name: string;
  author: string;
  license: string;
  licenseUrl: string;
  localPath: string;
  git: SourceGitInfo;
}

export interface ManifestSummary {
  totalFiles: number;
  totalBytes: number;
  includedFiles: number;
  excludedFiles: number;
  byType: Record<string, number>;
  byConversionStatus: Record<string, number>;
  readmeTopLevelSections: number;
  systemDesignSolutions: number;
  oodNotebooks: number;
  ankiDecks: number;
  ankiTotalNotes: number;
  ankiTotalCards: number;
  uniqueHotlinkedImages: number;
  hotlinkedImageStatus: Record<string, number>;
  duplicateImageBinaries: number;
}

export interface ReadmeSection {
  id: string;
  title: string;
  startLine: number;
  endLine: number;
  lineCount: number;
  subheadingCount: number;
  subheadings: string[];
  imageRefs: string[];
  codeBlockCount: number;
  tableRowCount: number;
}

export interface AnkiDeckSummary {
  sourcePath: string;
  fileSizeBytes: number;
  zipEntries: Array<{ name: string; sizeBytes: number }>;
  embeddedMediaCount: number;
  sqliteTables: string[];
  noteCount: number;
  cardCount: number;
  notesWithCodeMarkup: number;
  decks: string[];
  models: string[];
  cardTitles: string[];
}

export interface NotebookSummary {
  sourcePath: string;
  cellCount: number;
  markdownCells: number;
  codeCells: number;
  codeCellsWithOutputs: number;
  totalOutputs: number;
  outputTypes: string[];
  attachmentCount: number;
}

export interface HotlinkedImageRef {
  sourceFile: string;
  context: string;
}

export interface HotlinkedImageEntry {
  decodedUrl: string;
  filename: string;
  originalUrls: string[];
  references: HotlinkedImageRef[];
  exactLocalMatch: string | null;
  candidateLocalMatches: string[];
  status: 'exact_name_match' | 'needs_visual_match' | 'missing_locally';
}

export interface FileManifestEntry {
  path: string;
  type: string;
  sizeBytes: number;
  sha256: string;
  decision: 'include' | 'exclude';
  reason: string;
  destination: string | null;
  conversionStatus: string;
  details: Record<string, unknown>;
}

export interface AuditManifest {
  schemaVersion: string;
  milestone: string;
  generatedAt: string;
  source: SourceInfo;
  changesNotice: string;
  summary: ManifestSummary;
  readmeSections: ReadmeSection[];
  ankiDecks: AnkiDeckSummary[];
  notebooks: NotebookSummary[];
  hotlinkedImages: HotlinkedImageEntry[];
  duplicateImageBinaries: string[][];
  files: FileManifestEntry[];
}
