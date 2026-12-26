import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';

export interface InternalLinkTarget {
  type: 'primer' | 'design' | 'ood' | 'license';
  id: string;
  anchor?: string;
}

interface MarkdownViewProps {
  markdown: string;
  onInternalLink?: (target: InternalLinkTarget) => void;
}

const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    div: [...(defaultSchema.attributes?.['div'] ?? []), 'className', 'dataMissingFile', 'align'],
    p: [...(defaultSchema.attributes?.['p'] ?? []), 'align'],
    img: [...(defaultSchema.attributes?.['img'] ?? []), 'src', 'alt', 'width', 'height', 'loading'],
    code: [...(defaultSchema.attributes?.['code'] ?? []), 'className'],
    a: [...(defaultSchema.attributes?.['a'] ?? []), 'href', 'title', 'target', 'rel'],
  },
};

function slugifyHeading(children: unknown): string {
  const text = extractText(children);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function extractText(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: unknown } }).props;
    return extractText(props?.children);
  }
  return '';
}

function parseInternalHref(href: string): InternalLinkTarget | null {
  if (href.startsWith('#')) {
    return { type: 'primer', id: '', anchor: href.slice(1).toLowerCase().replace(/-+/g, '-') };
  }
  const clean = href.replace(/^\.\//, '');
  const [pathPart = '', hashPart] = clean.split('#');
  const designMatch = pathPart.match(/^solutions\/system_design\/([^/]+)\/README\.md$/);
  if (designMatch && designMatch[1]) {
    return hashPart
      ? { type: 'design', id: designMatch[1], anchor: hashPart }
      : { type: 'design', id: designMatch[1] };
  }
  const oodMatch = pathPart.match(/^solutions\/object_oriented_design\/([^/]+)\/[^/]+\.ipynb$/);
  if (oodMatch && oodMatch[1]) {
    return { type: 'ood', id: oodMatch[1] };
  }
  if (pathPart === 'LICENSE.txt') {
    return { type: 'license', id: 'license' };
  }
  return null;
}

export function MarkdownView({ markdown, onInternalLink }: MarkdownViewProps) {
  return (
    <div className="md-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
        components={{
          h1: ({ children }) => <h1 id={slugifyHeading(children)}>{children}</h1>,
          h2: ({ children }) => <h2 id={slugifyHeading(children)}>{children}</h2>,
          h3: ({ children }) => <h3 id={slugifyHeading(children)}>{children}</h3>,
          h4: ({ children }) => <h4 id={slugifyHeading(children)}>{children}</h4>,
          table: ({ children }) => (
            <div className="md-table-wrap">
              <table>{children}</table>
            </div>
          ),
          img: ({ src, alt }) => {
            if (!src || /^https?:\/\//i.test(src)) {
              return (
                <div className="missing-asset">
                  <strong>Blocked external image:</strong> <code>{src ?? 'unknown'}</code>{' '}
                  (external images are disabled).
                </div>
              );
            }
            return <img src={src} alt={alt ?? 'Diagram'} loading="lazy" className="md-diagram" />;
          },
          a: ({ href, children }) => {
            if (!href) return <>{children}</>;
            const internal = parseInternalHref(href);
            if (internal && onInternalLink) {
              return (
                <a
                  href={href}
                  onClick={(e) => {
                    e.preventDefault();
                    onInternalLink(internal);
                  }}
                >
                  {children}
                </a>
              );
            }
            if (/^https?:\/\//i.test(href)) {
              return (
                <a href={href} target="_blank" rel="noreferrer">
                  {children}
                </a>
              );
            }
            return (
              <span className="md-external-repo-ref" title={`Upstream repo file: source/${href}`}>
                {children}
              </span>
            );
          },
        }}
      >
        {markdown}
      </ReactMarkdown>
    </div>
  );
}
