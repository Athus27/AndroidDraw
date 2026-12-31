/** Session-only reference. The adapter owns the underlying native URI. */
export type SceneDocument = {
  id: string;
  name: string;
  writable: boolean;
};

export type SceneDocumentAdapter = {
  create: (options: {
    name: string;
    content: string;
  }) => Promise<SceneDocument>;
  open: () => Promise<{ file: File; document: SceneDocument }>;
  save: (options: { id: string; content: string }) => Promise<SceneDocument>;
};

const operations = new WeakMap<object, AbortController>();

export const invalidateSceneDocumentOperation = (editor: object) => {
  operations.get(editor)?.abort();
  // Keep the lock until the outstanding native operation actually finishes.
};

export const beginSceneDocumentOperation = (editor: object) => {
  if (operations.has(editor)) {
    return null;
  }
  const controller = new AbortController();
  operations.set(editor, controller);
  return {
    controller,
    isCurrent: () => !controller.signal.aborted,
    finish: () => {
      if (operations.get(editor) === controller) {
        operations.delete(editor);
      }
    },
  };
};

export const sceneDocumentName = (name: string) =>
  `${name.trim().replace(/(?:\.excalidraw)+$/i, "") || "Untitled"}.excalidraw`;

/** Cancel preparation without releasing a write already handed to the provider. */
export const awaitSceneDocumentPreparation = <T>(
  data: Promise<T>,
  signal: AbortSignal,
): Promise<T> => new Promise((resolve, reject) => {
  const abort = () => reject(new DOMException("Scene changed", "AbortError"));
  if (signal.aborted) {
    abort();
    return;
  }
  signal.addEventListener("abort", abort, { once: true });
  data.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
});
