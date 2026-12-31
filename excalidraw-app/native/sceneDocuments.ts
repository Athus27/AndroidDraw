import { Capacitor, registerPlugin } from "@capacitor/core";

import type {
  SceneDocument,
  SceneDocumentAdapter,
} from "@excalidraw/excalidraw/data/sceneDocument";

type SceneDocumentsPlugin = {
  create: SceneDocumentAdapter["create"];
  save: SceneDocumentAdapter["save"];
  open: () => Promise<{
    document: SceneDocument;
    data: string;
    mimeType?: string | null;
  }>;
};

const plugin = registerPlugin<SceneDocumentsPlugin>("SceneDocuments");

const callNative = async <T>(operation: () => Promise<T>): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    if ((error as { code?: string })?.code === "CANCELED") {
      throw new DOMException("Document selection canceled", "AbortError");
    }
    throw error;
  }
};

export const androidSceneDocuments: SceneDocumentAdapter = {
  create: (options) => callNative(() => plugin.create(options)),
  save: (options) => callNative(() => plugin.save(options)),
  open: () =>
    callNative(async () => {
      const result = await plugin.open();
      const bytes = Uint8Array.from(atob(result.data), (character) =>
        character.charCodeAt(0),
      );
      return {
        document: result.document,
        file: new File([bytes], result.document.name, {
          type: result.mimeType || "application/octet-stream",
        }),
      };
    }),
};

export const getSceneDocumentAdapter = () =>
  Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android"
    ? androidSceneDocuments
    : undefined;
