import { vi } from "vitest";

const native = vi.hoisted(() => ({
  create: vi.fn(),
  save: vi.fn(),
  open: vi.fn(),
  platform: "android",
  isNative: true,
}));

vi.mock("@capacitor/core", () => ({
  registerPlugin: () => native,
  Capacitor: {
    isNativePlatform: () => native.isNative,
    getPlatform: () => native.platform,
  },
}));

import { androidSceneDocuments, getSceneDocumentAdapter } from "../native/sceneDocuments";

beforeEach(() => {
  vi.clearAllMocks();
  native.isNative = true;
  native.platform = "android";
});

it("only enables document access on native Android", () => {
  expect(getSceneDocumentAdapter()).toBe(androidSceneDocuments);
  native.platform = "ios";
  expect(getSceneDocumentAdapter()).toBeUndefined();
  native.platform = "android";
  native.isNative = false;
  expect(getSceneDocumentAdapter()).toBeUndefined();
});

it("maps picker cancellation, but preserves actual provider failures", async () => {
  native.create.mockRejectedValueOnce({ code: "CANCELED" });
  await expect(androidSceneDocuments.create({ name: "A", content: "{}" }))
    .rejects.toMatchObject({ name: "AbortError" });
  native.create.mockRejectedValueOnce({ code: "WRITE_FAILED" });
  await expect(androidSceneDocuments.create({ name: "A", content: "{}" }))
    .rejects.toMatchObject({ code: "WRITE_FAILED" });
});

it("preserves bytes, generic MIME, and the selected document name", async () => {
  const bytes = new TextEncoder().encode('{"text":"Olá 😀"}');
  native.open.mockResolvedValue({
    data: btoa(String.fromCharCode(...bytes)),
    mimeType: "application/octet-stream",
    document: { id: "id", name: "Estudo.excalidraw", writable: false },
  });
  const { file, document } = await androidSceneDocuments.open();
  const contents = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(file);
  });
  expect(contents).toBe('{"text":"Olá 😀"}');
  expect(file.name).toBe("Estudo.excalidraw");
  expect(document.writable).toBe(false);
});

it("sends the unmodified JSON and opaque document id when saving", async () => {
  native.save.mockResolvedValue({ id: "id", name: "A.excalidraw", writable: true });
  await androidSceneDocuments.save({ id: "id", content: '{"text":"Olá"}' });
  expect(native.save).toHaveBeenCalledWith({ id: "id", content: '{"text":"Olá"}' });
});
