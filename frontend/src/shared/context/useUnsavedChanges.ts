import { createContext, useContext, useEffect, useId } from 'react';

export interface UnsavedChangesContextValue {
  readonly isDirty: boolean;
  readonly hasProvider: boolean;
  readonly setSourceDirty: (sourceId: string, dirty: boolean) => void;
  readonly requestNavigation: (proceed: () => void) => void;
}

export const DEFAULT_UNSAVED_CHANGES_CONTEXT: UnsavedChangesContextValue = {
  isDirty: false,
  hasProvider: false,
  setSourceDirty: () => {},
  requestNavigation: (proceed) => {
    proceed();
  },
};

export const UnsavedChangesContext = createContext<UnsavedChangesContextValue>(
  DEFAULT_UNSAVED_CHANGES_CONTEXT,
);

export function useUnsavedChanges(): UnsavedChangesContextValue {
  return useContext(UnsavedChangesContext);
}

export function useRegisterUnsavedChanges(dirty: boolean): void {
  const sourceId = useId();
  const { setSourceDirty } = useUnsavedChanges();

  useEffect(() => {
    setSourceDirty(sourceId, dirty);
  }, [dirty, setSourceDirty, sourceId]);

  useEffect(() => {
    return () => {
      setSourceDirty(sourceId, false);
    };
  }, [setSourceDirty, sourceId]);
}
