import {
  getDefaultAppState,
  cleanAppStateForExport,
  clearAppStateForLocalStorage,
} from "../appState";
import { restoreAppState } from "../data/restore";

const document = { id: "session-a", name: "Estudo.excalidraw", writable: true };

describe("scene document session", () => {
  it("starts without a native document", () => {
    expect(getDefaultAppState().sceneDocument).toBeNull();
  });

  it("does not restore a document from imported or previous state", () => {
    const state = { ...getDefaultAppState(), sceneDocument: document };
    expect(restoreAppState(state, state).sceneDocument).toBeNull();
    expect(restoreAppState({}, state).sceneDocument).toBeNull();
  });

  it("never exports or persists the document reference", () => {
    const state = { ...getDefaultAppState(), sceneDocument: document };
    expect(cleanAppStateForExport(state)).not.toHaveProperty("sceneDocument");
    expect(clearAppStateForLocalStorage(state)).not.toHaveProperty(
      "sceneDocument",
    );
  });
});
