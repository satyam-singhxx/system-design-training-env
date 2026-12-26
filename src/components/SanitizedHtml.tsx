import { useMemo } from 'react';
import DOMPurify from 'dompurify';

interface SanitizedHtmlProps {
  html: string;
  className?: string;
}

export function SanitizedHtml({ html, className }: SanitizedHtmlProps) {
  const clean = useMemo(
    () =>
      DOMPurify.sanitize(html, {
        FORBID_ATTR: ['style', 'srcset', 'data-canonical-src'],
        FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
        ADD_ATTR: ['target', 'rel', 'data-missing-file'],
      }),
    [html]
  );

  return (
    <div
      className={className ? `anki-html ${className}` : 'anki-html'}
      dangerouslySetInnerHTML={{ __html: clean }}
    />
  );
}
