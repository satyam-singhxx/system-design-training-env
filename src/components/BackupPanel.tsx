import { useState, type ChangeEvent } from 'react';
import {
  buildExportJson,
  validateProgressImport,
  type ImportValidationResult,
  type ProgressStateV1,
  type ValidCourseIds,
} from '../lib/progress';

interface BackupPanelProps {
  state: ProgressStateV1;
  validIds: ValidCourseIds;
  onImportApply: (next: ProgressStateV1) => void;
  onReset: () => void;
}

export function BackupPanel({ state, validIds, onImportApply, onReset }: BackupPanelProps) {
  const [pasteText, setPasteText] = useState('');
  const [validation, setValidation] = useState<ImportValidationResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const exportJson = buildExportJson(state);

  const handleDownload = () => {
    const blob = new Blob([exportJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const date = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `system-design-progress-v3-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg(`Downloaded system-design-progress-v3-${date}.json.`);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportJson);
      setStatusMsg('Copied versioned JSON backup to clipboard.');
    } catch {
      setStatusMsg('Clipboard write blocked by browser — use Download JSON instead.');
    }
  };

  const runValidation = (raw: string) => {
    setStatusMsg(null);
    const res = validateProgressImport(raw, validIds);
    setValidation(res);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setPasteText(text);
      runValidation(text);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleApply = () => {
    if (!validation?.ok || !validation.data) return;
    onImportApply(validation.data);
    setStatusMsg('Import applied and saved to localStorage.');
    setValidation(null);
    setPasteText('');
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Progress Backup (Versioned JSON v3)</h2>
          <p className="panel-sub">
            Single export/import for completions, quiz scores, SM-2 schedules, design practice
            notes/rubrics, passed missions, interview attempts, and theme. Migrates{' '}
            <span className="mono">v1</span> and <span className="mono">v2</span> backups without
            data loss.
          </p>
        </div>
        <span className="badge info">schemaVersion: 3</span>
      </div>

      <div className="content-pad">
        {statusMsg && (
          <div className="inline-notice ok" role="status">
            {statusMsg}
          </div>
        )}

        <div className="backup-grid">
          <section className="subcard">
            <h3>Export Current Progress</h3>
            <p className="muted-p">
              Last updated: <span className="mono">{state.updatedAt}</span>
            </p>
            <div className="btn-row">
              <button type="button" className="btn primary" onClick={handleDownload}>
                Download JSON
              </button>
              <button type="button" className="btn" onClick={handleCopy}>
                Copy JSON
              </button>
            </div>
            <pre className="code-block" style={{ maxHeight: 240, marginTop: 12 }}>
              <code>{exportJson}</code>
            </pre>
          </section>

          <section className="subcard">
            <h3>Import &amp; Validate JSON</h3>
            <p className="muted-p">
              Upload a backup file or paste JSON below. Nothing changes until validation passes and
              you click <strong>Apply Import</strong>.
            </p>
            <div className="btn-row" style={{ marginBottom: 10 }}>
              <label className="btn file-btn">
                Choose .json file
                <input type="file" accept=".json,application/json" onChange={handleFileChange} />
              </label>
              <button
                type="button"
                className="btn"
                onClick={() => runValidation(pasteText)}
                disabled={pasteText.trim().length === 0}
              >
                Validate JSON
              </button>
            </div>
            <textarea
              className="json-textarea mono"
              rows={8}
              placeholder='Paste exported JSON with "schemaVersion": 3 (or 2 / 1) here...'
              aria-label="Paste JSON backup to validate"
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                setValidation(null);
              }}
            />

            {validation && !validation.ok && (
              <div className="inline-notice err" role="alert" style={{ marginTop: 10 }}>
                <strong>Validation failed — import blocked:</strong>
                <ul>
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {validation && validation.ok && validation.data && (
              <div className="inline-notice ok" style={{ marginTop: 10 }}>
                <strong>Validation passed!</strong> Ready to import:{' '}
                {validation.data.completed.primer.length} Primer topics,{' '}
                {validation.data.completed.designs.length} Designs,{' '}
                {validation.data.completed.ood.length} OOD notebooks,{' '}
                {validation.data.completed.cards.length} Anki cards,{' '}
                {Object.keys(validation.data.quizResults).length} quiz results,{' '}
                {Object.keys(validation.data.sm2).length} SM-2 schedules,{' '}
                {Object.keys(validation.data.practice).length} practice drafts,{' '}
                {validation.data.missionsPassed.length} missions passed,{' '}
                {validation.data.interviews.length} interview attempts, theme{' '}
                <span className="mono">{validation.data.theme}</span>.
                {validation.warnings.length > 0 && (
                  <ul style={{ marginTop: 6 }}>
                    {validation.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                )}
                <div style={{ marginTop: 10 }}>
                  <button type="button" className="btn primary" onClick={handleApply}>
                    Apply Import
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        <section className="subcard" style={{ marginTop: 16 }}>
          <h3>Reset Local Progress</h3>
          <p className="muted-p">
            Clears all completed items in <span className="mono">localStorage</span>. Export a
            backup first if you want to keep your history.
          </p>
          {!confirmReset ? (
            <button type="button" className="btn danger" onClick={() => setConfirmReset(true)}>
              Reset All Progress
            </button>
          ) : (
            <div className="btn-row">
              <button
                type="button"
                className="btn danger-solid"
                onClick={() => {
                  onReset();
                  setConfirmReset(false);
                  setStatusMsg('All progress cleared.');
                }}
              >
                Confirm Reset
              </button>
              <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
                Cancel
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
