"use client";

import { useEffect, useRef } from "react";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import {
  bracketMatching,
  defaultHighlightStyle,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import type { ArenaLanguage } from "@/lib/arena/languages";

const LANG: Record<ArenaLanguage, () => Extension> = {
  python: () => python(),
  cpp: () => cpp(),
  java: () => java(),
  javascript: () => javascript(),
};

/**
 * Kod muharriri (CodeMirror 6). Arenada nusxa olish, kesish, joylashtirish va
 * sudrab tashlash bloklangan — urinish `onBlocked` orqali qoidabuzarlik sifatida xabar qilinadi.
 */
export function CodeEditor({
  value,
  language,
  dark,
  onChange,
  onBlocked,
  readOnly = false,
}: {
  value: string;
  language: ArenaLanguage;
  dark: boolean;
  onChange: (value: string) => void;
  onBlocked?: (kind: "paste" | "copy") => void;
  readOnly?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const langConf = useRef(new Compartment());
  const themeConf = useRef(new Compartment());
  const roConf = useRef(new Compartment());
  const handlers = useRef({ onChange, onBlocked });
  useEffect(() => {
    handlers.current = { onChange, onBlocked };
  });

  useEffect(() => {
    if (!host.current) return;
    const block = (kind: "paste" | "copy") => (event: Event) => {
      event.preventDefault();
      handlers.current.onBlocked?.(kind);
      return true;
    };
    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightActiveLine(),
        history(),
        drawSelection(),
        indentOnInput(),
        bracketMatching(),
        indentUnit.of("    "),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
        langConf.current.of(LANG[language]()),
        themeConf.current.of(dark ? oneDark : []),
        roConf.current.of(EditorState.readOnly.of(readOnly)),
        EditorView.domEventHandlers({
          paste: block("paste"),
          copy: block("copy"),
          cut: block("copy"),
          drop: block("paste"),
          dragstart: block("copy"),
        }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) handlers.current.onChange(u.state.doc.toString());
        }),
        EditorView.theme({
          "&": { height: "100%", fontSize: "14px" },
          ".cm-scroller": { fontFamily: "var(--font-mono, ui-monospace, monospace)" },
        }),
      ],
    });
    view.current = new EditorView({ state, parent: host.current });
    return () => {
      view.current?.destroy();
      view.current = null;
    };
    // Muharrir bir marta yaratiladi; til, mavzu va matn quyidagi effektlarda yangilanadi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    view.current?.dispatch({ effects: langConf.current.reconfigure(LANG[language]()) });
  }, [language]);
  useEffect(() => {
    view.current?.dispatch({ effects: themeConf.current.reconfigure(dark ? oneDark : []) });
  }, [dark]);
  useEffect(() => {
    view.current?.dispatch({ effects: roConf.current.reconfigure(EditorState.readOnly.of(readOnly)) });
  }, [readOnly]);
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
    }
  }, [value]);

  return <div ref={host} className="h-full min-h-0 overflow-hidden" />;
}
