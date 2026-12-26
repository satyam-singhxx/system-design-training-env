export interface ParsedDesignSections {
  title: string;
  requirements: string;
  estimates: string;
  architecture: string;
  deepDives: string;
  scalingAndFailures: string;
}

/**
 * Splits a system design solution README into verbatim excerpts matching
 * the 5 solution-backed practice steps. Zero source text is dropped or altered.
 */
export function parseDesignSolution(markdown: string, fallbackTitle: string): ParsedDesignSections {
  const lines = markdown.split(/\r?\n/);
  const findHeading = (prefix: string, start = 0): number => {
    for (let i = start; i < lines.length; i++) {
      if ((lines[i] ?? '').trim().startsWith(prefix)) return i;
    }
    return -1;
  };

  const titleIdx = findHeading('# ');
  const title =
    titleIdx >= 0 ? (lines[titleIdx] ?? '').replace(/^#\s+/, '').trim() : fallbackTitle;

  const step1Idx = findHeading('## Step 1');
  const calcIdx = findHeading('#### Calculate usage', Math.max(0, step1Idx));
  const step2Idx = findHeading('## Step 2');
  const step3Idx = findHeading('## Step 3');
  const step4Idx = findHeading('## Step 4');

  const slice = (from: number, to: number): string => {
    if (from < 0) return '';
    const end = to >= 0 ? to : lines.length;
    return lines.slice(from, end).join('\n').trim();
  };

  const requirements =
    step1Idx >= 0 && calcIdx > step1Idx
      ? slice(step1Idx, calcIdx)
      : slice(step1Idx, step2Idx);

  const estimates = calcIdx >= 0 && step2Idx > calcIdx ? slice(calcIdx, step2Idx) : '';
  const architecture = slice(step2Idx, step3Idx);
  const deepDives = slice(step3Idx, step4Idx);
  const scalingAndFailures = slice(step4Idx, lines.length);

  return {
    title,
    requirements,
    estimates,
    architecture,
    deepDives,
    scalingAndFailures,
  };
}
