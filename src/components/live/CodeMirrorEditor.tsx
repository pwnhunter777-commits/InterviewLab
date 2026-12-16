import React, { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';
import { java } from '@codemirror/lang-java';
import { cpp } from '@codemirror/lang-cpp';
import type { CodingLanguage } from '../../types/interview';

export type { CodingLanguage };

interface CodeMirrorEditorProps {
  value: string;
  language: CodingLanguage;
  disabled?: boolean;
  onChange: (nextCode: string) => void;
}

function getLanguageExtension(language: CodingLanguage) {
  switch (language) {
    case 'python':
      return python();
    case 'java':
      return java();
    case 'c':
    case 'cpp':
      return cpp();
    case 'javascript':
    default:
      return javascript();
  }
}

export const CodeMirrorEditor: React.FC<CodeMirrorEditorProps> = ({
  value,
  language,
  disabled = false,
  onChange,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const parent = hostRef.current;
    if (!parent) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        getLanguageExtension(language),
        EditorView.editable.of(!disabled),
        EditorView.lineWrapping,
        EditorView.theme({
          '&': {
            fontSize: '13px',
            minHeight: '260px',
            maxHeight: '420px',
            backgroundColor: 'var(--bg)',
            color: 'var(--text-main)',
          },
          '.cm-content': {
            caretColor: 'var(--accent)',
          },
          '.cm-line, .cm-line span': {
            color: 'var(--text-main)',
          },
          '.cm-cursor, .cm-dropCursor': {
            borderLeftColor: 'var(--accent)',
          },
          '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
            backgroundColor: 'color-mix(in srgb, var(--accent) 22%, transparent)',
          },
          '.cm-activeLine': {
            backgroundColor: 'color-mix(in srgb, var(--card) 70%, transparent)',
          },
          '.cm-gutters': {
            backgroundColor: 'var(--card)',
            color: 'var(--text-secondary)',
            borderRight: '1px solid var(--border)',
          },
          '.cm-activeLineGutter': {
            backgroundColor: 'color-mix(in srgb, var(--accent) 14%, transparent)',
            color: 'var(--text-main)',
          },
          '.cm-panels': {
            backgroundColor: 'var(--card)',
            color: 'var(--text-main)',
            borderColor: 'var(--border)',
          },
          '.cm-scroller': {
            overflow: 'auto',
            fontFamily: 'var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace)',
          },
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Rebuild editor cleanly when language or disabled state changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, disabled]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return (
    <div
      ref={hostRef}
      className="rounded-lg overflow-hidden border border-line bg-canvas"
      aria-label="Coding solution editor"
    />
  );
};

export default CodeMirrorEditor;
