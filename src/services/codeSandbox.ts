import { CodingLanguage, CodingTestCase, CodingTestCaseResult } from '../types/interview';

export interface SandboxRunResult {
  executionMode: 'browser_js_worker' | 'external_sandbox' | 'ai_static_review';
  ranTests: boolean;
  results: CodingTestCaseResult[];
  passedCount: number;
  totalCount: number;
  stdout: string;
  stderr: string;
  runtimeMs?: number;
  note: string;
}

export function deepEqualValues(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, idx) => deepEqualValues(item, b[idx]));
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const keysA = Object.keys(a as Record<string, unknown>);
    const keysB = Object.keys(b as Record<string, unknown>);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((k) =>
      deepEqualValues(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k]
      )
    );
  }
  return false;
}

export function formatValue(val: unknown): string {
  if (val === undefined) return 'undefined';
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export async function runJavaScriptInWorker(params: {
  code: string;
  functionName: string;
  testCases: CodingTestCase[];
  timeoutMs?: number;
}): Promise<SandboxRunResult> {
  const { code, functionName, testCases, timeoutMs = 2000 } = params;
  const runnableCases = testCases.filter((tc) => Array.isArray(tc.args));

  if (typeof Worker === 'undefined' || runnableCases.length === 0) {
    return {
      executionMode: 'ai_static_review',
      ranTests: false,
      results: [],
      passedCount: 0,
      totalCount: testCases.length,
      stdout: '',
      stderr: '',
      note: 'Web Worker execution unavailable or structured test args missing; use Submit for AI Review.',
    };
  }

  const workerSource = `
    self.onmessage = function(e) {
      const { code, functionName, cases } = e.data;
      const logs = [];
      const origConsole = {
        log: (...args) => logs.push(args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')),
        error: (...args) => logs.push('ERR: ' + args.map(String).join(' ')),
      };
      const results = [];
      const t0 = performance.now();
      try {
        const factory = new Function('console', '"use strict";\\n' + code + '\\n; return typeof ' + functionName + ' === "function" ? ' + functionName + ' : null;');
        const fn = factory(origConsole);
        if (typeof fn !== 'function') {
          self.postMessage({
            ok: false,
            error: 'Function "' + functionName + '" was not defined. Keep the starter function signature.',
            logs,
            runtimeMs: Math.round(performance.now() - t0),
          });
          return;
        }
        for (let i = 0; i < cases.length; i++) {
          const tc = cases[i];
          try {
            const clonedArgs = JSON.parse(JSON.stringify(tc.args || []));
            const actual = fn(...clonedArgs);
            results.push({ index: i, actual, error: null });
          } catch (caseErr) {
            results.push({ index: i, actual: null, error: caseErr && caseErr.message ? caseErr.message : String(caseErr) });
          }
        }
        self.postMessage({
          ok: true,
          results,
          logs,
          runtimeMs: Math.round(performance.now() - t0),
        });
      } catch (err) {
        self.postMessage({
          ok: false,
          error: err && err.message ? err.message : String(err),
          logs,
          runtimeMs: Math.round(performance.now() - t0),
        });
      }
    };
  `;

  return new Promise((resolve) => {
    const blob = new Blob([workerSource], { type: 'application/javascript' });
    const blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(blobUrl);
    let settled = false;

    const cleanup = () => {
      try {
        worker.terminate();
      } catch {
        // ignore
      }
      URL.revokeObjectURL(blobUrl);
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        executionMode: 'browser_js_worker',
        ranTests: false,
        results: [],
        passedCount: 0,
        totalCount: runnableCases.length,
        stdout: '',
        stderr: `Execution timed out after ${timeoutMs}ms (possible infinite loop).`,
        runtimeMs: timeoutMs,
        note: 'Executed in isolated browser Web Worker with strict timeout.',
      });
    }, timeoutMs);

    worker.onmessage = (event) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();

      const data = event.data as {
        ok: boolean;
        error?: string;
        logs?: string[];
        runtimeMs?: number;
        results?: Array<{ index: number; actual: unknown; error: string | null }>;
      };

      const stdout = Array.isArray(data.logs) ? data.logs.join('\n').slice(0, 3000) : '';
      if (!data.ok) {
        resolve({
          executionMode: 'browser_js_worker',
          ranTests: false,
          results: [],
          passedCount: 0,
          totalCount: runnableCases.length,
          stdout,
          stderr: data.error || 'Runtime error',
          runtimeMs: data.runtimeMs ?? 0,
          note: 'Isolated browser Web Worker execution reported a syntax/runtime error.',
        });
        return;
      }

      const evaluated: CodingTestCaseResult[] = runnableCases.map((tc, idx) => {
        const r = data.results?.find((x) => x.index === idx);
        if (!r || r.error) {
          return {
            index: idx + 1,
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            actualOutput: r?.error ? `Error: ${r.error}` : 'No output',
            passed: false,
            error: r?.error || undefined,
          };
        }
        const passed = deepEqualValues(r.actual, tc.expectedValue);
        return {
          index: idx + 1,
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          actualOutput: formatValue(r.actual),
          passed,
        };
      });

      const passedCount = evaluated.filter((x) => x.passed).length;
      resolve({
        executionMode: 'browser_js_worker',
        ranTests: true,
        results: evaluated,
        passedCount,
        totalCount: evaluated.length,
        stdout,
        stderr: '',
        runtimeMs: data.runtimeMs ?? 0,
        note: `Executed ${evaluated.length} structured test case(s) inside an isolated browser Web Worker (${passedCount}/${evaluated.length} passed).`,
      });
    };

    worker.onerror = (err) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve({
        executionMode: 'browser_js_worker',
        ranTests: false,
        results: [],
        passedCount: 0,
        totalCount: runnableCases.length,
        stdout: '',
        stderr: err.message || 'Web Worker syntax error.',
        note: 'Isolated browser Web Worker stopped on syntax error.',
      });
    };

    worker.postMessage({ code, functionName, cases: runnableCases });
  });
}

export function canRunInBrowserWorker(language: CodingLanguage): boolean {
  return language === 'javascript';
}
