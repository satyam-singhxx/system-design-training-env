import rawManifest from '../../audit/manifest.json';
import rawLicense from '../content/meta/license.json';
import rawPrimer from '../content/primer.json';
import rawDesigns from '../content/designs.json';
import rawOod from '../content/ood.json';
import rawCards from '../content/cards.json';
import rawImageMap from '../content/image-map.json';
import type { AuditManifest } from '../types/manifest';
import type {
  AnkiDeckContent,
  DesignSolutionContent,
  ImageMapEntry,
  LicenseData,
  OodNotebookContent,
  PrimerSectionContent,
} from '../types/content';
import type { ValidCourseIds } from './progress';
import { stripMarkupForSearch, type SearchDocument } from './search';

export const manifest = rawManifest as unknown as AuditManifest;
export const licenseData = rawLicense as unknown as LicenseData;
export const primerSections = rawPrimer as unknown as PrimerSectionContent[];
export const designs = rawDesigns as unknown as DesignSolutionContent[];
export const oodNotebooks = rawOod as unknown as OodNotebookContent[];
export const ankiDecks = rawCards as unknown as AnkiDeckContent[];
export const imageMap = rawImageMap as unknown as ImageMapEntry[];

export const totalCardCount = ankiDecks.reduce((acc, d) => acc + d.cardCount, 0);

export const validCourseIds: ValidCourseIds = {
  primer: new Set(primerSections.map((s) => s.id)),
  designs: new Set(designs.map((d) => d.slug)),
  ood: new Set(oodNotebooks.map((n) => n.slug)),
  cards: new Set(ankiDecks.flatMap((d) => d.cards.map((c) => c.noteId))),
};

export interface OrderedLessonRef {
  bucket: 'primer' | 'designs' | 'ood';
  id: string;
  title: string;
}

export const orderedLessons: OrderedLessonRef[] = [
  ...primerSections.map((s) => ({ bucket: 'primer' as const, id: s.id, title: s.title })),
  ...designs.map((d) => ({ bucket: 'designs' as const, id: d.slug, title: d.title })),
  ...oodNotebooks.map((n) => ({ bucket: 'ood' as const, id: n.slug, title: n.title })),
];

export function buildSearchIndex(): SearchDocument[] {
  const docs: SearchDocument[] = [];

  for (const s of primerSections) {
    docs.push({
      key: `primer:${s.id}`,
      category: 'topic',
      title: s.title,
      subtitle: `source/${s.sourcePath}#L${s.startLine}-L${s.endLine}`,
      body: stripMarkupForSearch(s.markdown),
      target: { view: 'primer', id: s.id },
    });
  }

  for (const d of designs) {
    docs.push({
      key: `design:${d.slug}`,
      category: 'design',
      title: d.title,
      subtitle: `source/${d.sourcePath}`,
      body: stripMarkupForSearch(d.markdown),
      target: { view: 'design', id: d.slug },
    });
    for (const cf of d.codeFiles) {
      docs.push({
        key: `code:${cf.sourcePath}`,
        category: 'code',
        title: cf.filename,
        subtitle: `Design code · source/${cf.sourcePath}`,
        body: cf.content,
        target: { view: 'design', id: d.slug },
      });
    }
  }

  for (const nb of oodNotebooks) {
    const nbBody = nb.cells
      .map((c) => {
        const outText = c.outputs.map((o) => o.text ?? o.raw ?? '').join('\n');
        return `${c.source}\n${outText}`;
      })
      .join('\n\n');
    docs.push({
      key: `ood:${nb.slug}`,
      category: 'notebook',
      title: nb.title,
      subtitle: `source/${nb.sourcePath}`,
      body: stripMarkupForSearch(nbBody),
      target: { view: 'ood', id: nb.slug },
    });
    for (const cf of nb.codeFiles) {
      docs.push({
        key: `code:${cf.sourcePath}`,
        category: 'code',
        title: cf.filename,
        subtitle: `OOD code · source/${cf.sourcePath}`,
        body: cf.content,
        target: { view: 'ood', id: nb.slug },
      });
    }
  }

  for (const dk of ankiDecks) {
    for (const card of dk.cards) {
      docs.push({
        key: `card:${card.noteId}`,
        category: 'card',
        title: card.frontText,
        subtitle: `Anki · ${dk.name}`,
        body: stripMarkupForSearch(`${card.frontHtml} ${card.backHtml}`),
        target: { view: 'cards', deckSlug: dk.slug, noteId: card.noteId },
      });
    }
  }

  return docs;
}
