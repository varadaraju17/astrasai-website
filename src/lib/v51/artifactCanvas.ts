export interface CanvasVersion {
  id: string;
  label: string;
  content: string;
  createdAt: string;
}

export interface CanvasState {
  versions: CanvasVersion[];
  cursor: number;
}

export function createCanvasState(initialContent: string, label = 'Initial draft'): CanvasState {
  return {
    versions: [
      {
        id: 'v1',
        label,
        content: initialContent,
        createdAt: new Date().toISOString(),
      },
    ],
    cursor: 0,
  };
}

export function getActiveCanvasContent(state: CanvasState): string {
  return state.versions[state.cursor]?.content ?? '';
}

export function pushCanvasVersion(
  state: CanvasState,
  content: string,
  label?: string
): CanvasState {
  const truncated = state.versions.slice(0, state.cursor + 1);
  if (truncated[truncated.length - 1]?.content === content) return state;
  const nextIndex = truncated.length + 1;
  const next: CanvasVersion = {
    id: `v${nextIndex}`,
    label: label?.trim() || `Revision ${nextIndex}`,
    content,
    createdAt: new Date().toISOString(),
  };
  const versions = [...truncated, next].slice(-30);
  return { versions, cursor: versions.length - 1 };
}

export function undoCanvas(state: CanvasState): CanvasState {
  if (state.cursor <= 0) return state;
  return { ...state, cursor: state.cursor - 1 };
}

export function redoCanvas(state: CanvasState): CanvasState {
  if (state.cursor >= state.versions.length - 1) return state;
  return { ...state, cursor: state.cursor + 1 };
}

export function restoreCanvasVersion(state: CanvasState, versionId: string): CanvasState {
  const found = state.versions.find((v) => v.id === versionId);
  if (!found) return state;
  return pushCanvasVersion(state, found.content, `Restored ${found.id}`);
}

export function computeLineDiffSummary(
  previousText: string,
  currentText: string
): { added: number; removed: number; unchanged: number } {
  const prevLines = previousText.split('\n');
  const currLines = currentText.split('\n');
  const prevSet = new Set(prevLines);
  const currSet = new Set(currLines);

  let added = 0;
  let unchanged = 0;
  for (const line of currLines) {
    if (prevSet.has(line)) unchanged += 1;
    else added += 1;
  }
  let removed = 0;
  for (const line of prevLines) {
    if (!currSet.has(line)) removed += 1;
  }
  return { added, removed, unchanged };
}
