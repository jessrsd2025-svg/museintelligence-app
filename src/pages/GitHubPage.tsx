import React, { useState } from 'react';
import { CheckCircle2, GitBranch, Play, XCircle } from 'lucide-react';
import {
  GitHubPinFetchResult,
  pinAndFetchGitHub,
  runOfflineGitHubSelfTest,
  SelfTestCheck,
} from '../utils/validators';

interface GitHubPageProps {
  isOnline: boolean;
}

export const GitHubPage: React.FC<GitHubPageProps> = ({ isOnline }) => {
  const [repo, setRepo] = useState('psf/requests');
  const [refInput, setRefInput] = useState('v2.32.3');
  const [filePath, setFilePath] = useState('LICENSE');

  const [selfTestResult, setSelfTestResult] = useState<{
    exitCode: number;
    checks: SelfTestCheck[];
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [fetchResult, setFetchResult] = useState<GitHubPinFetchResult | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const handleSelfTest = async () => {
    try {
      const res = await runOfflineGitHubSelfTest();
      setSelfTestResult(res);
    } catch (err) {
      setSelfTestResult({
        exitCode: 1,
        checks: [
          {
            name: 'Offline self-test execution',
            passed: false,
            detail: err instanceof Error ? err.message : String(err),
          },
        ],
      });
    }
  };

  const handlePinAndFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFetchError(null);
    setFetchResult(null);

    if (!isOnline) {
      setFetchError('Offline — GitHub pin-and-fetch requires a network connection. The offline self-test above works offline.');
      return;
    }

    setLoading(true);
    try {
      const res = await pinAndFetchGitHub(repo, refInput, filePath);
      setFetchResult(res);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="muse-h1">GitHub — TOOL-GH-01</h1>

      <p className="m-0 text-base">
        All GitHub reads go through <code className="muse-code-inline">TOOL-GH-01</code> (
        <code className="muse-code-inline">tools/github_call.py</code>): pin a ref to a commit SHA,
        then fetch only at that SHA. Branch names are refused.
      </p>

      {/* Visible rule note above the form (§2.8) */}
      <div className="muse-card border-[#1a1a2e] bg-[#f4f7fc]">
        <p className="m-0 font-bold text-[#1a1a2e]">
          commit_sha is the anchor; branch names are not.
        </p>
        <p className="m-0 mt-1 text-sm text-[#333]">
          Read-only fetch at a pinned commit SHA. Does not write, publish, push, or mutate any
          repository.
        </p>
      </div>

      {/* Offline self-test */}
      <section className="muse-card space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="muse-h2 m-0">Offline self-test</h2>
            <p className="m-0 mt-0.5 text-sm text-[#444]">
              Verifies branch-name refusal, 40-hex SHA validation, path hygiene, and SHA-256 hashing locally.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleSelfTest()}
            className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-[6px] border border-[#1a1a2e] bg-[#fdfdf8] px-4 text-base font-semibold text-[#1a1a2e] sm:w-auto"
          >
            <Play className="h-4 w-4 shrink-0" aria-hidden="true" />
            Run the offline self-test
          </button>
        </div>

        {selfTestResult && (
          <div
            role="status"
            className={`rounded-[6px] border p-3 ${
              selfTestResult.exitCode === 0
                ? 'border-[#0a6e0a] bg-[#eaf7ea] text-[#0a4f0a]'
                : 'border-[#b00020] bg-[#fdecec] text-[#7a0016]'
            }`}
          >
            <p className="m-0 font-bold">
              Self-test exit code: {selfTestResult.exitCode} (
              {selfTestResult.exitCode === 0 ? 'passed' : 'failed'})
            </p>
            <ul className="mt-2 mb-0 list-none space-y-1.5 p-0 text-sm">
              {selfTestResult.checks.map((chk) => (
                <li key={chk.name} className="flex items-start gap-2">
                  {chk.passed ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0a6e0a]" aria-hidden="true" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#b00020]" aria-hidden="true" />
                  )}
                  <span className="break-words">
                    <strong>{chk.name}:</strong> {chk.detail}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Pin and fetch form — vertically stacked full-width inputs (§2.8) */}
      <section className="muse-card space-y-3">
        <div className="flex items-center gap-2">
          <GitBranch className="h-5 w-5 text-[#1a1a2e]" aria-hidden="true" />
          <h2 className="muse-h2 m-0">Pin and fetch</h2>
        </div>

        <form onSubmit={(e) => void handlePinAndFetch(e)} className="space-y-3">
          <div>
            <label htmlFor="gh-repo" className="mb-1 block text-sm font-bold text-[#1a1a2e]">
              Repo (owner/name)
            </label>
            <input
              id="gh-repo"
              type="text"
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              required
              className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-3 py-2 text-base text-[#1a1a1a]"
            />
          </div>

          <div>
            <label htmlFor="gh-ref" className="mb-1 block text-sm font-bold text-[#1a1a2e]">
              Ref (tag or 40-hex SHA — branch names are refused)
            </label>
            <input
              id="gh-ref"
              type="text"
              value={refInput}
              onChange={(e) => setRefInput(e.target.value)}
              required
              className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-3 py-2 text-base text-[#1a1a1a]"
            />
          </div>

          <div>
            <label htmlFor="gh-path" className="mb-1 block text-sm font-bold text-[#1a1a2e]">
              Path
            </label>
            <input
              id="gh-path"
              type="text"
              value={filePath}
              onChange={(e) => setFilePath(e.target.value)}
              className="min-h-[44px] w-full rounded-[6px] border border-[#ccc] bg-white px-3 py-2 text-base text-[#1a1a1a]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-[6px] bg-[#1a1a2e] px-4 py-2.5 text-base font-semibold text-[#fdfdf8] disabled:opacity-60"
          >
            {loading ? 'Pinning & fetching…' : 'Pin and fetch'}
          </button>
        </form>

        {fetchError && (
          <div
            role="alert"
            className="rounded-[6px] border border-[#b00020] bg-[#fdecec] p-3 text-sm font-semibold text-[#7a0016]"
          >
            Refused or failed: {fetchError}
          </div>
        )}

        {fetchResult && (
          <div
            role="status"
            className="space-y-2 rounded-[6px] border border-[#0a6e0a] bg-[#eaf7ea] p-3 text-sm text-[#0a4f0a]"
          >
            <p className="m-0 break-all">
              <strong>Pinned:</strong>{' '}
              <code className="muse-code-inline">
                {fetchResult.repo}@{fetchResult.inputRef}
              </code>{' '}
              → <code className="muse-code-inline">{fetchResult.pinnedSha}</code>
            </p>
            {fetchResult.path && (
              <>
                <p className="m-0 break-all">
                  <strong>Fetched:</strong>{' '}
                  <code className="muse-code-inline">{fetchResult.path}</code> ({fetchResult.bytes}{' '}
                  bytes)
                </p>
                <p className="m-0 break-all">
                  <strong>SHA-256:</strong>{' '}
                  <code className="muse-code-inline">{fetchResult.sha256}</code>
                </p>
              </>
            )}
            {fetchResult.contentPreview && (
              <pre className="muse-pre mt-2 mb-0 text-[#1a1a1a]" tabIndex={0}>
                <code>{fetchResult.contentPreview}</code>
              </pre>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
