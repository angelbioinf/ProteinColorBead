import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fetchSymbols } from "@/lib/api";
import { DEFAULT_SETTINGS } from "@/lib/settings";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [spec, setSpec] = useState(null);
  const [specError, setSpecError] = useState(null);
  const [alignment, setAlignmentState] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [selection, setSelection] = useState(null);
  const [sourceFile, setSourceFile] = useState(null);

  useEffect(() => {
    fetchSymbols().then(setSpec).catch(() => setSpecError("Could not load the symbol specification from the server."));
  }, []);

  const setAlignment = useCallback((a, file = null) => {
    setAlignmentState(a);
    setSourceFile(file);
    setSelection(null);
  }, []);
  const updateSetting = useCallback((key, value) => setSettings((s) => ({ ...s, [key]: value })), []);
  const resetSettings = useCallback(() => setSettings(DEFAULT_SETTINGS), []);

  const value = useMemo(
    () => ({ spec, specError, alignment, setAlignment, sourceFile, settings, updateSetting, resetSettings, selection, setSelection }),
    [spec, specError, alignment, setAlignment, sourceFile, settings, updateSetting, resetSettings, selection]
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
