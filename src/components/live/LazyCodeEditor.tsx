import React, { Suspense } from 'react';
import type { CodingLanguage } from './CodeMirrorEditor';

const CodeMirrorEditor = React.lazy(() => import('./CodeMirrorEditor'));

interface LazyCodeEditorProps {
  value: string;
  language: CodingLanguage;
  disabled?: boolean;
  onChange: (nextCode: string) => void;
}

export const LazyCodeEditor: React.FC<LazyCodeEditorProps> = (props) => {
  return (
    <Suspense
      fallback={
        <div className="h-60 rounded-lg border border-slate-800 bg-slate-900 text-slate-400 flex items-center justify-center text-xs">
          Loading code editor...
        </div>
      }
    >
      <CodeMirrorEditor {...props} />
    </Suspense>
  );
};
