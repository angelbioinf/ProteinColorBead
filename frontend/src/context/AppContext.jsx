import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fetchSymbols } from "@/lib/api";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { emptyHistory, initWorking, pushHistory, redo, undo, validate } from "@/lib/alignmentEditor";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [spec, setSpec] = useState(null);
  const [specError, setSpecError] = useState(null);
  const [alignment, setAlignmentState] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [selection, setSelection] = useState(null);
  const [sourceFile, setSourceFile] = useState(null);
  // Editing layer: immutable original, working copy (= alignment), history, last saved state.
  const [original, setOriginal] = useState(null);
  const [history, setHistory] = useState(emptyHistory);
  const [saved, setSaved] = useState(null);
  const [editMode, setEditMode] = useState(false);

  useEffect(() => {
    fetchSymbols().then(setSpec).catch(() => setSpecError("Could not load the symbol specification from the server."));
  }, []);

  const setAlignment = useCallback((a, file = null) => {
    const w = a && initWorking(a);
    setAlignmentState(w);
    setOriginal(w);
    setSaved(w);
    setHistory(emptyHistory());
    setSourceFile(file);
    setSelection(null);
  }, []);

  const applyEdit = useCallback((next, nextSelection) => {
    if (!next || next === alignment) return false;
    if (validate(original, next).length) return false;
    setHistory((h) => pushHistory(h, alignment));
    setAlignmentState(next);
    setSelection(nextSelection ?? null);
    return true;
  }, [alignment, original]);

  const step = useCallback((fn) => {
    const r = fn(history, alignment);
    if (!r) return;
    setHistory(r.history);
    setAlignmentState(r.state);
    setSelection(null);
  }, [history, alignment]);
  const undoEdit = useCallback(() => step(undo), [step]);
  const redoEdit = useCallback(() => step(redo), [step]);
  const restoreOriginal = useCallback(() => {
    if (alignment === original) return;
    setHistory((h) => pushHistory(h, alignment));
    setAlignmentState(original);
    setSaved(original);
    setSelection(null);
  }, [alignment, original]);
  const markSaved = useCallback(() => setSaved(alignment), [alignment]);

  const isEdited = !!alignment && alignment !== original && alignment.edited === true;
  const dirty = !!alignment && alignment !== saved;

  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const updateSetting = useCallback((key, value) => setSettings((s) => ({ ...s, [key]: value })), []);
  const resetSettings = useCallback(() => setSettings(DEFAULT_SETTINGS), []);

  const value = useMemo(
    () => ({
      spec, specError, alignment, setAlignment, sourceFile, settings, updateSetting, resetSettings, selection, setSelection,
      original, editMode, setEditMode, applyEdit, undoEdit, redoEdit, restoreOriginal, markSaved,
      canUndo: history.past.length > 0, canRedo: history.future.length > 0, isEdited, dirty,
    }),
    [spec, specError, alignment, setAlignment, sourceFile, settings, updateSetting, resetSettings, selection,
      original, editMode, applyEdit, undoEdit, redoEdit, restoreOriginal, markSaved, history, isEdited, dirty]
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
