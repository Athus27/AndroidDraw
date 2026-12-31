import React from "react";
import { vi } from "vitest";

import { CaptureUpdateAction } from "@excalidraw/element";

import { actionClearCanvas } from "../actions/actionCanvas";
import {
  actionLoadScene,
  actionSaveToActiveFile,
} from "../actions/actionExport";
import { serializeAsJSON } from "../data/json";
import { restoreAppState } from "../data/restore";
import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { act, render } from "./test-utils";

import type { Action } from "../actions/types";
import type { SceneDocumentAdapter } from "../data/sceneDocument";

const { h } = window;
const documentA = { id: "a", name: "Estudo.excalidraw", writable: true };
const documentB = { id: "b", name: "Outro.excalidraw", writable: true };
let adapter: SceneDocumentAdapter;

const run = async (action: Action) => {
  await act(async () => {
    const result = await action.perform(
      h.app.scene.getElementsIncludingDeleted(),
      h.state,
      undefined,
      h.app,
    );
    h.app.syncActionResult(result);
  });
};

const makeExcalidrawFile = (
  name: string,
  elements = [
    API.createElement({ type: "rectangle", id: "rect-open" }),
    API.createElement({ type: "text", id: "txt-open", text: "Olá 😀" }),
  ],
  mimeType = "application/octet-stream",
) => {
  const json = serializeAsJSON(elements, h.state, {}, "local");
  return new File([json], name, { type: mimeType });
};

beforeEach(async () => {
  adapter = {
    create: vi.fn().mockResolvedValue(documentB),
    save: vi.fn().mockResolvedValue(documentA),
    open: vi.fn(),
  };
  await render(<Excalidraw sceneDocumentAdapter={adapter} />);
  API.setElements([API.createElement({ type: "rectangle", id: "initial" })]);
  API.setAppState({ name: "Atual", sceneDocument: documentA });
});

it("opens a valid .excalidraw file with generic MIME and binds sceneDocument", async () => {
  vi.mocked(adapter.open).mockResolvedValue({
    document: documentB,
    file: makeExcalidrawFile(documentB.name),
  });

  await run(actionLoadScene);

  expect(h.state.sceneDocument).toEqual(documentB);
  expect(h.state.fileHandle).toBeNull();
  expect(h.state.name).toBe("Outro");
  expect(h.state.errorMessage).toBeNull();
  expect(h.elements.map((el) => el.id)).toEqual(["rect-open", "txt-open"]);
  const textEl = h.elements.find((el) => el.id === "txt-open");
  expect(textEl && "text" in textEl ? textEl.text : "").toBe("Olá 😀");
});

it("keeps active sceneDocument after editing and saves back to the same document", async () => {
  vi.mocked(adapter.open).mockResolvedValue({
    document: documentB,
    file: makeExcalidrawFile(documentB.name),
  });
  vi.mocked(adapter.save).mockResolvedValue(documentB);

  await run(actionLoadScene);
  API.setElements([
    API.createElement({ type: "rectangle", id: "rect-open" }),
    API.createElement({ type: "text", id: "txt-open", text: "Editado" }),
  ]);
  expect(h.state.sceneDocument).toEqual(documentB);

  await run(actionSaveToActiveFile);
  expect(adapter.save).toHaveBeenCalledTimes(1);
  expect(adapter.save).toHaveBeenCalledWith(
    expect.objectContaining({ id: "b" }),
  );
  expect(adapter.create).not.toHaveBeenCalled();
});

it("preserves current scene and active document when open is canceled", async () => {
  vi.mocked(adapter.open).mockRejectedValue(
    new DOMException("Canceled", "AbortError"),
  );

  await run(actionLoadScene);

  expect(h.state.sceneDocument).toEqual(documentA);
  expect(h.state.name).toBe("Atual");
  expect(h.elements.map((el) => el.id)).toEqual(["initial"]);
  expect(h.state.errorMessage).toBeNull();
});

it("preserves current scene and active document when opening an invalid file", async () => {
  vi.mocked(adapter.open).mockResolvedValue({
    document: documentB,
    file: new File(["{not valid json"], documentB.name, {
      type: "application/octet-stream",
    }),
  });

  await run(actionLoadScene);

  expect(h.state.sceneDocument).toEqual(documentA);
  expect(h.state.name).toBe("Atual");
  expect(h.elements.map((el) => el.id)).toEqual(["initial"]);
  expect(h.state.errorMessage).toBeTruthy();
});

it("preserves current scene and active document on read failure", async () => {
  vi.mocked(adapter.open).mockRejectedValue(new Error("READ_FAILED"));

  await run(actionLoadScene);

  expect(h.state.sceneDocument).toEqual(documentA);
  expect(h.elements.map((el) => el.id)).toEqual(["initial"]);
  expect(h.state.errorMessage).toBeTruthy();
});

it("does not bind a non-.excalidraw file as a writable sceneDocument", async () => {
  const jsonDoc = { id: "json-1", name: "backup.json", writable: true };
  vi.mocked(adapter.open).mockResolvedValue({
    document: jsonDoc,
    file: makeExcalidrawFile(jsonDoc.name, undefined, "application/json"),
  });

  await run(actionLoadScene);

  expect(h.state.sceneDocument).toBeNull();
  expect(h.state.fileHandle).toBeNull();
});

it("unlinks sceneDocument on clearCanvas so the next save creates a new file", async () => {
  await run(actionClearCanvas);
  expect(h.state.sceneDocument).toBeNull();

  API.setElements([API.createElement({ type: "rectangle", id: "new-rect" })]);
  await run(actionSaveToActiveFile);

  expect(adapter.save).not.toHaveBeenCalled();
  expect(adapter.create).toHaveBeenCalledTimes(1);
});

it("unlinks sceneDocument when restoring a scene without a document", async () => {
  await act(async () => {
    h.app.updateScene({
      elements: [API.createElement({ type: "ellipse", id: "restored" })],
      appState: restoreAppState({}, null),
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  });

  expect(h.state.sceneDocument).toBeNull();
});
