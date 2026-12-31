import React from "react";
import { vi } from "vitest";

import {
  actionSaveFileToDisk,
  actionSaveToActiveFile,
  actionLoadScene,
} from "../actions/actionExport";
import { actionClearCanvas } from "../actions/actionCanvas";
import { Excalidraw } from "../index";
import { serializeAsJSON } from "../data/json";

import { API } from "./helpers/api";
import { act, render } from "./test-utils";

import type { Action } from "../actions/types";
import type { SceneDocumentAdapter } from "../data/sceneDocument";

const { h } = window;
const documentA = { id: "a", name: "Estudo.excalidraw", writable: true };
const documentB = { id: "b", name: "Cópia.excalidraw", writable: true };
let adapter: SceneDocumentAdapter;

const run = async (action: Action) => {
  await act(async () => {
    const result = await action.perform(h.app.scene.getElementsIncludingDeleted(), h.state, undefined, h.app);
    h.app.syncActionResult(result);
  });
};

beforeEach(async () => {
  adapter = {
    create: vi.fn().mockResolvedValue(documentA),
    save: vi.fn().mockResolvedValue(documentA),
    open: vi.fn(),
  };
  await render(<Excalidraw sceneDocumentAdapter={adapter} />);
  API.setElements([API.createElement({ type: "rectangle", id: "rect" })]);
  API.setAppState({ name: "Estudo" });
});

it("enables native Save before a document exists", () => {
  expect(h.app.actionManager.isActionEnabled(actionSaveToActiveFile)).toBe(
    true,
  );
});

it("creates a scene, then updates the same document", async () => {
  await run(actionSaveToActiveFile);
  expect(adapter.create).toHaveBeenCalledWith(
    expect.objectContaining({ name: "Estudo.excalidraw" }),
  );
  expect(h.state.sceneDocument).toEqual(documentA);
  const content = JSON.parse(
    vi.mocked(adapter.create).mock.calls[0][0].content,
  );
  expect(content.type).toBe("excalidraw");
  expect(content.elements[0].id).toBe("rect");
  expect(content.appState).not.toHaveProperty("sceneDocument");
  await run(actionSaveToActiveFile);
  expect(adapter.save).toHaveBeenCalledWith(
    expect.objectContaining({ id: "a" }),
  );
  expect(adapter.create).toHaveBeenCalledTimes(1);
});

it("Save as switches to B only after writing B", async () => {
  API.setAppState({ sceneDocument: documentA });
  vi.mocked(adapter.create).mockResolvedValue(documentB);
  await run(actionSaveFileToDisk);
  expect(h.state.sceneDocument).toEqual(documentB);
  expect(h.state.name).toBe("Cópia");
  vi.mocked(adapter.save).mockResolvedValue(documentB);
  await run(actionSaveToActiveFile);
  expect(adapter.save).toHaveBeenCalledWith(
    expect.objectContaining({ id: "b" }),
  );
});

it("cancel keeps A and permits another attempt without a success toast", async () => {
  API.setAppState({ sceneDocument: documentA });
  vi.mocked(adapter.create).mockRejectedValueOnce(
    new DOMException("Canceled", "AbortError"),
  );
  await run(actionSaveFileToDisk);
  expect(h.state.sceneDocument).toEqual(documentA);
  expect(h.state.toast).toBeNull();
  expect(h.state.errorMessage).toBeNull();
  await run(actionSaveFileToDisk);
  expect(adapter.create).toHaveBeenCalledTimes(2);
});

it("write failure keeps the scene and A, with a visible recovery message", async () => {
  API.setAppState({ sceneDocument: documentA });
  vi.mocked(adapter.save).mockRejectedValue(new Error("provider failed"));
  await run(actionSaveToActiveFile);
  expect(h.state.sceneDocument).toEqual(documentA);
  expect(h.elements[0].id).toBe("rect");
  expect(h.state.errorMessage).toBeTruthy();
  expect(h.state.toast).toBeNull();
});

it("does not overwrite a read-only document", async () => {
  API.setAppState({ sceneDocument: { ...documentA, writable: false } });
  await run(actionSaveToActiveFile);
  expect(adapter.save).not.toHaveBeenCalled();
  expect(adapter.create).not.toHaveBeenCalled();
  expect(h.state.errorMessage).toBeTruthy();
});

it("prevents save/open overlap and waits for completion before success", async () => {
  let complete!: (value: typeof documentA) => void;
  vi.mocked(adapter.create).mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  const pending = actionSaveFileToDisk.perform(
    h.app.scene.getElementsIncludingDeleted(),
    h.state,
    undefined,
    h.app,
  );
  await act(async () => {
    await Promise.resolve();
  });
  expect(h.state.sceneDocument).toBeNull();
  expect(h.state.toast).toBeNull();
  await run(actionSaveToActiveFile);
  await run(actionLoadScene);
  expect(adapter.create).toHaveBeenCalledTimes(1);
  expect(adapter.open).not.toHaveBeenCalled();
  complete(documentA);
  await act(async () => {
    h.app.syncActionResult(await pending);
  });
  expect(h.state.sceneDocument).toEqual(documentA);
});

it("does not bind a late save result after clearing the scene", async () => {
  let complete!: (value: typeof documentA) => void;
  vi.mocked(adapter.create).mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  const pending = actionSaveFileToDisk.perform(
    h.app.scene.getElementsIncludingDeleted(),
    h.state,
    undefined,
    h.app,
  );
  await act(async () => {
    await Promise.resolve();
  });
  await run(actionClearCanvas);
  complete(documentA);
  await act(async () => {
    h.app.syncActionResult(await pending);
  });
  expect(h.state.sceneDocument).toBeNull();
  expect(h.state.toast).toBeNull();
});

it("does not save an image whose data is missing", async () => {
  API.setElements([
    API.createElement({
      type: "image",
      fileId: "missing" as any,
      status: "saved",
    }),
  ]);
  await run(actionSaveFileToDisk);
  expect(adapter.create).not.toHaveBeenCalled();
  expect(h.state.errorMessage).toBeTruthy();
});

it("opens an editable scene and binds it only after validation", async () => {
  const text = API.createElement({ type: "text", id: "text", text: "Olá 😀" });
  vi.mocked(adapter.open).mockResolvedValue({
    file: new File(
      [serializeAsJSON([text], h.state, {}, "local")],
      documentB.name,
      { type: "application/octet-stream" },
    ),
    document: documentB,
  });
  await run(actionLoadScene);
  expect(h.elements[0]).toMatchObject({ id: "text", text: "Olá 😀" });
  expect(h.state.sceneDocument).toEqual(documentB);
});

it("invalid input and canceled opening preserve the previous scene and reference", async () => {
  API.setAppState({ sceneDocument: documentA });
  vi.mocked(adapter.open).mockResolvedValue({
    file: new File(["invalid"], "invalid.excalidraw"),
    document: documentB,
  });
  await run(actionLoadScene);
  expect(h.elements[0].id).toBe("rect");
  expect(h.state.sceneDocument).toEqual(documentA);
  expect(h.state.errorMessage).toBeTruthy();
  vi.mocked(adapter.open).mockRejectedValue(
    new DOMException("Canceled", "AbortError"),
  );
  await run(actionLoadScene);
  expect(h.state.sceneDocument).toEqual(documentA);
});
