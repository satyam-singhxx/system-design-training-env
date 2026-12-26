export interface LicenseData {
  sourcePath: string;
  sha256: string;
  text: string;
}

export interface ImageReplacement {
  original: string;
  decoded: string;
  filename: string;
  resolvedTo: string | null;
  status: string;
}

export interface PrimerSectionContent {
  id: string;
  title: string;
  sourcePath: string;
  startLine: number;
  endLine: number;
  lineCount: number;
  wordCount: number;
  codeBlockCount: number;
  tableRowCount: number;
  sha256: string;
  anchors: string[];
  markdown: string;
  imageReplacements: ImageReplacement[];
  missingImages: string[];
}

export interface ExtractedCodeFile {
  filename: string;
  sourcePath: string;
  sha256: string;
  lineCount: number;
  content: string;
}

export interface ExtraLocalImage {
  sourcePath: string;
  publicUrl: string;
  sha256: string;
  note: string;
}

export interface DesignSolutionContent {
  slug: string;
  title: string;
  sourcePath: string;
  sha256: string;
  lineCount: number;
  wordCount: number;
  codeBlockCount: number;
  tableRowCount: number;
  markdown: string;
  imageReplacements: ImageReplacement[];
  missingImages: string[];
  codeFiles: ExtractedCodeFile[];
  extraLocalImages: ExtraLocalImage[];
}

export interface NotebookOutput {
  outputType: string;
  name?: string;
  text?: string;
  raw?: string;
}

export interface NotebookCell {
  index: number;
  cellType: 'markdown' | 'code' | string;
  source: string;
  executionCount: number | null;
  outputs: NotebookOutput[];
}

export interface OodNotebookContent {
  slug: string;
  title: string;
  sourcePath: string;
  sha256: string;
  cells: NotebookCell[];
  codeFiles: ExtractedCodeFile[];
}

export interface AnkiCardContent {
  noteId: string;
  deckName: string;
  modelName: string;
  tags: string[];
  frontText: string;
  frontHtml: string;
  backHtml: string;
  hasCode: boolean;
  imageReplacements: ImageReplacement[];
  missingImages: string[];
}

export interface AnkiDeckContent {
  slug: string;
  name: string;
  sourcePath: string;
  sha256: string;
  noteCount: number;
  cardCount: number;
  missingImageCount: number;
  cards: AnkiCardContent[];
}

export interface ImageMapEntry {
  filename: string;
  decodedUrl: string;
  originalUrls: string[];
  status: 'exact_name_match' | 'verified_local_match' | 'missing_locally';
  localSourcePath: string | null;
  publicUrl: string | null;
  method: string;
  note: string;
  references: Array<{ sourceFile: string; context: string }>;
}
