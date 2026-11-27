import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Download, FileSpreadsheet, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { examinerExamsApi } from '../../../api/examinerExamsApi';
import { examinerImportApi } from '../../../api/examinerImportApi';
import { ExamStatus } from '../../../utils/constants';
import { AppShell } from '../../../components/layout/AppShell';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { ErrorState } from '../../../components/ui/ErrorState';
import { FileDropzone } from '../../../components/ui/FileDropzone';
import { Select } from '../../../components/ui/Select';
import { Table } from '../../../components/ui/Table';
import { Tabs } from '../../../components/ui/Tabs';
import { ImportErrorTable } from '../../../components/examiner/ImportErrorTable';

export function ImportPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'candidates' ? 'candidates' : 'questions';
  const paramExamId = searchParams.get('examId') || '';

  const [exams, setExams] = useState([]);
  const [targetExamId, setTargetExamId] = useState(paramExamId);
  const [selectedFile, setSelectedFile] = useState(null);
  const [dryRunResult, setDryRunResult] = useState(null);
  const [importedResult, setImportedResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    examinerExamsApi
      .getExams({ pageSize: 50 })
      .then((res) => {
        const eligible = (res.items || []).filter((e) => e.status !== ExamStatus.Completed);
        setExams(eligible);
        if (!targetExamId && eligible.length > 0) {
          setTargetExamId(eligible[0].examId);
        }
      })
      .catch(() => {});
  }, [targetExamId]);

  const resetAll = () => {
    setSelectedFile(null);
    setDryRunResult(null);
    setImportedResult(null);
    setError(null);
  };

  const handleTabChange = (tab) => {
    resetAll();
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const handleFile = async (file) => {
    if (activeTab === 'candidates' && !targetExamId) {
      toast.error('Select a target exam first.');
      return;
    }
    setSelectedFile(file);
    setDryRunResult(null);
    setImportedResult(null);
    setError(null);
    setLoading(true);
    try {
      const res =
        activeTab === 'questions'
          ? await examinerImportApi.importQuestions(file, true)
          : await examinerImportApi.importCandidates(file, targetExamId, true);
      setDryRunResult(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleCommitImport = async () => {
    if (!selectedFile || !dryRunResult || dryRunResult.validRows === 0 || loading) return;
    setLoading(true);
    try {
      const res =
        activeTab === 'questions'
          ? await examinerImportApi.importQuestions(selectedFile, false)
          : await examinerImportApi.importCandidates(selectedFile, targetExamId, false);
      setImportedResult(res);
      toast.success(`Imported ${res.imported} valid rows`);
    } catch (err) {
      toast.error(err?.message || 'Import failed');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadTemplate = async (name) => {
    try {
      const { blob, filename } = await examinerImportApi.downloadTemplate(name);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download template');
    }
  };

  const handleDownloadErrorLog = () => {
    if (!dryRunResult?.errors?.length) return;
    const header = 'Row,Field,Value,Message';
    const lines = dryRunResult.errors.map(
      (e) => `${e.row},"${e.field}","${e.value || ''}","${e.message}"`
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'error_log.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const previewColumns =
    activeTab === 'questions'
      ? [
          { key: 'row', header: 'Row', render: (r) => <span className="font-mono text-xs">{r.row}</span> },
          { key: 'type', header: 'Type', render: (r) => <Badge variant="primary">{r.type}</Badge> },
          { key: 'text', header: 'Prompt', render: (r) => <span className="text-xs truncate block max-w-[200px]">{r.text}</span> },
          { key: 'category', header: 'Category', render: (r) => <span className="text-xs">{r.category}</span> },
          { key: 'marks', header: 'Marks', render: (r) => <span className="font-mono text-xs">{r.marks}</span> },
        ]
      : [
          { key: 'row', header: 'Row', render: (r) => <span className="font-mono text-xs">{r.row}</span> },
          { key: 'email', header: 'Email', render: (r) => <span className="font-mono text-xs">{r.email}</span> },
          { key: 'fullName', header: 'Full name', render: (r) => <span className="text-xs">{r.fullName}</span> },
        ];

  return (
    <AppShell breadcrumbs={[{ label: 'Examiner', to: '/examiner' }, { label: 'Bulk Import' }]}>
      <div className="space-y-6 pb-12">
        <div>
          <h1 className="text-[32px] leading-[40px] font-bold text-on-surface tracking-tight">
            Bulk Import
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Validate and import questions or candidate rosters from UTF-8 CSV or JSON files.
          </p>
        </div>

        <Tabs
          tabs={[
            { key: 'questions', label: 'Questions' },
            { key: 'candidates', label: 'Candidates' },
          ]}
          activeKey={activeTab}
          onChange={handleTabChange}
        />

        {activeTab === 'candidates' && (
          <Card padding="p-4" className="flex items-center justify-between gap-4">
            <div className="w-80">
              <Select
                label="Target exam"
                value={targetExamId}
                onChange={(e) => {
                  setTargetExamId(e.target.value);
                  resetAll();
                }}
                options={exams.map((ex) => ({ value: ex.examId, label: ex.title }))}
              />
            </div>
            <p className="text-xs text-on-surface-variant max-w-lg">
              Rows are matched to existing candidate accounts by email. Unknown emails are reported; accounts are created by an administrator.
            </p>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 5 cols: Dropzone + Templates */}
          <div className="lg:col-span-5 space-y-5">
            <FileDropzone
              accept={activeTab === 'questions' ? '.csv,.json' : '.csv'}
              onFileSelected={handleFile}
              disabled={loading}
            />

            <Card className="space-y-4">
              <h2 className="text-sm font-semibold text-on-surface">
                Templates and documentation
              </h2>

              <div className="flex flex-wrap gap-2">
                {activeTab === 'questions' ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleDownloadTemplate('questions.csv')}
                    >
                      <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                      questions.csv
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleDownloadTemplate('questions.json')}
                    >
                      <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                      questions.json
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleDownloadTemplate('candidates.csv')}
                  >
                    <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                    candidates.csv
                  </Button>
                )}
              </div>

              <div className="bg-surface-container-low rounded-lg p-3.5 space-y-2 text-xs text-on-surface-variant">
                <div className="font-semibold text-on-surface">Formatting guide</div>
                {activeTab === 'questions' ? (
                  <ul className="list-disc list-inside space-y-1">
                    <li>
                      Required columns: <code className="font-mono text-primary">type</code>,{' '}
                      <code className="font-mono text-primary">text</code>,{' '}
                      <code className="font-mono text-primary">category</code>,{' '}
                      <code className="font-mono text-primary">difficulty</code>,{' '}
                      <code className="font-mono text-primary">marks</code>.
                    </li>
                    <li>
                      Wrap inline code snippets in backticks like{' '}
                      <code className="font-mono text-primary">`SELECT *`</code>.
                    </li>
                    <li>Maximum 1,000 rows per upload.</li>
                  </ul>
                ) : (
                  <ul className="list-disc list-inside space-y-1">
                    <li>
                      Required column: <code className="font-mono text-primary">email</code>.
                    </li>
                    <li>Maximum 500 roster rows per upload.</li>
                  </ul>
                )}
              </div>
            </Card>
          </div>

          {/* Right 7 cols: Validation & Preview */}
          <div className="lg:col-span-7 space-y-4">
            {error ? (
              <ErrorState
                message={error.message || 'Validation failed.'}
                onRetry={() => selectedFile && handleFile(selectedFile)}
              />
            ) : importedResult ? (
              <Card className="space-y-4 border-answered-border">
                <div className="flex items-center gap-3 text-answered">
                  <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
                  <div>
                    <h2 className="text-base font-semibold">Import completed</h2>
                    <p className="text-xs text-on-surface-variant">
                      Imported {importedResult.imported} valid row(s) from {importedResult.fileName}.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Link
                    to={
                      activeTab === 'questions'
                        ? '/examiner/question-bank'
                        : `/examiner/exams/${targetExamId}/builder/candidates`
                    }
                  >
                    <Button>
                      {activeTab === 'questions' ? 'View in question bank' : 'Back to candidates'}
                    </Button>
                  </Link>
                  <Button variant="secondary" onClick={resetAll}>
                    Import another file
                  </Button>
                </div>
              </Card>
            ) : dryRunResult ? (
              <Card className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-on-surface">
                      {dryRunResult.fileName}
                    </h2>
                    <p className="text-xs text-on-surface-variant font-mono">
                      {Math.max(1, Math.round(dryRunResult.sizeBytes / 1024))} KB · {dryRunResult.totalRows} rows
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="answered">{dryRunResult.validRows} valid</Badge>
                    <Badge variant={dryRunResult.errors.length > 0 ? 'danger' : 'unvisited'}>
                      {dryRunResult.errors.length} errors
                    </Badge>
                  </div>
                </div>

                {dryRunResult.errors.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-danger">
                        Validation errors
                      </h3>
                      <Button size="sm" variant="ghost" onClick={handleDownloadErrorLog}>
                        <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                        Download error log
                      </Button>
                    </div>
                    <ImportErrorTable errors={dryRunResult.errors} />
                  </div>
                )}

                {dryRunResult.preview.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                      Valid rows preview (first {dryRunResult.preview.length})
                    </h3>
                    <Table
                      columns={previewColumns}
                      rows={dryRunResult.preview}
                      keyField="row"
                      caption="Valid import preview"
                    />
                  </div>
                )}

                <div className="pt-3 border-t border-border-subtle flex items-center justify-between">
                  <Button variant="ghost" onClick={resetAll} disabled={loading}>
                    <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                    Cancel and re-upload
                  </Button>
                  <Button
                    onClick={handleCommitImport}
                    loading={loading}
                    disabled={dryRunResult.validRows === 0}
                  >
                    Import {dryRunResult.validRows} valid rows
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="p-12 text-center space-y-2 text-on-surface-variant">
                <FileSpreadsheet className="w-8 h-8 mx-auto opacity-60" strokeWidth={1.5} />
                <div className="text-sm font-medium text-on-surface">
                  Select a file to run validation
                </div>
                <p className="text-xs">
                  We validate every row on the server before importing anything.
                </p>
              </Card>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
