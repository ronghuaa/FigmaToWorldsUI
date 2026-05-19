import { zipSync, strToU8 } from "fflate";

type LabelEntry = {
  className: string;
  rawName: string;
  text: string;
  stringId: string | null;
  fontSize: string | null;
};
type ImageEntry = {
  className: string;
  rawName: string;
  path: string;
  kind: "image" | "vector";
};

type SelectionNode = {
  id: string;
  name: string;
  type: string;
  uxml: string;
  uss: string;
  hrstrings: string;
  warnings: string[];
  labels: LabelEntry[];
  images: ImageEntry[];
  stringCount: number;
};

type ExportPayload = {
  filename: string;
  uxml: string;
  uss: string;
  hrstrings: string;
  readme: string;
  assets: { path: string; bytes: Uint8Array }[];
};

type PluginMessage =
  | { type: "selection"; nodes: SelectionNode[] }
  | { type: "export-result"; payload: ExportPayload | null };

type TabKey = "uxml" | "uss" | "strings" | "images";

const list = document.getElementById("selection-list") as HTMLUListElement;
const exportBtn = document.getElementById("export") as HTMLButtonElement;
const preview = document.getElementById("preview") as HTMLElement;
const paneUxml = document.getElementById("pane-uxml") as HTMLPreElement;
const paneUss = document.getElementById("pane-uss") as HTMLPreElement;
const paneStrings = document.getElementById("pane-strings") as HTMLPreElement;
const paneImages = document.getElementById("pane-images") as HTMLElement;
const badgeStrings = document.getElementById("badge-strings") as HTMLSpanElement;
const badgeImages = document.getElementById("badge-images") as HTMLSpanElement;
const textSection = document.getElementById("text-section") as HTMLElement;
const textList = document.getElementById("text-list") as HTMLElement;
const textCount = document.getElementById("text-count") as HTMLSpanElement;
const warningsEl = document.getElementById("warnings") as HTMLElement;
const tabBtns = Array.from(document.querySelectorAll<HTMLButtonElement>(".tab"));

const panes: Record<TabKey, HTMLElement> = {
  uxml: paneUxml,
  uss: paneUss,
  strings: paneStrings,
  images: paneImages,
};

let current: SelectionNode | null = null;

window.onmessage = (event: MessageEvent<{ pluginMessage?: PluginMessage }>) => {
  const msg = event.data.pluginMessage;
  if (!msg) return;
  if (msg.type === "selection") renderSelection(msg.nodes);
  else if (msg.type === "export-result") handleExportResult(msg.payload);
};

function renderSelection(nodes: SelectionNode[]) {
  list.innerHTML = "";
  current = nodes[0] ?? null;

  if (nodes.length === 0) {
    list.classList.add("empty");
    const li = document.createElement("li");
    li.className = "placeholder";
    li.textContent = "Select a frame in Figma";
    list.appendChild(li);
    setExportLabel("Export UXML + USS");
    exportBtn.disabled = true;
    preview.hidden = true;
    textSection.hidden = true;
    warningsEl.hidden = true;
    return;
  }

  list.classList.remove("empty");
  for (const node of nodes) {
    const li = document.createElement("li");
    li.textContent = node.name;
    const type = document.createElement("span");
    type.className = "type";
    type.textContent = node.type;
    li.appendChild(type);
    list.appendChild(li);
  }
  exportBtn.disabled = false;
  preview.hidden = false;
  setExportLabel("Export UXML + USS");
  renderPreview();
}

function renderPreview() {
  if (!current) return;
  paneUxml.textContent = current.uxml;
  paneUss.textContent = current.uss;
  paneStrings.textContent = current.hrstrings;
  badgeStrings.textContent = String(current.stringCount);
  renderImages(current.images);
  badgeImages.textContent = String(current.images.length);
  renderLabels(current.labels);
  renderWarnings(current.warnings);
}

function renderLabels(labels: LabelEntry[]) {
  textList.innerHTML = "";
  textCount.textContent = String(labels.length);

  if (labels.length === 0) {
    textSection.hidden = true;
    return;
  }
  textSection.hidden = false;

  const ul = document.createElement("ul");
  for (const l of labels) {
    const li = document.createElement("li");

    const idRow = document.createElement("span");
    idRow.className = "label-class";
    const idPart = l.stringId ? `[${l.stringId}]  .${l.className}` : `.${l.className}`;
    idRow.textContent = l.fontSize ? `${idPart}  ·  ${l.fontSize}` : idPart;

    const text = document.createElement("span");
    if (l.text.length === 0) {
      text.className = "label-text empty-text";
      text.textContent = "(empty)";
    } else {
      text.className = "label-text";
      text.textContent = l.text;
    }
    li.appendChild(idRow);
    li.appendChild(text);
    ul.appendChild(li);
  }
  textList.appendChild(ul);
}

function renderImages(images: ImageEntry[]) {
  paneImages.innerHTML = "";
  if (images.length === 0) {
    paneImages.appendChild(emptyState("No images or vectors in this UI."));
    return;
  }
  const ul = document.createElement("ul");
  for (const img of images) {
    const li = document.createElement("li");

    const row = document.createElement("div");
    row.className = "image-row";

    const badge = document.createElement("span");
    badge.className = `kind-badge ${img.kind}`;
    badge.textContent = img.kind;

    const path = document.createElement("span");
    path.className = "image-path";
    path.textContent = img.path;

    row.appendChild(badge);
    row.appendChild(path);

    const cls = document.createElement("span");
    cls.className = "label-class";
    cls.textContent = `.${img.className}`;

    li.appendChild(row);
    li.appendChild(cls);
    ul.appendChild(li);
  }
  paneImages.appendChild(ul);
}

function emptyState(text: string): HTMLElement {
  const div = document.createElement("div");
  div.className = "empty-state";
  div.textContent = text;
  return div;
}

function renderWarnings(warnings: string[]) {
  warningsEl.innerHTML = "";
  if (warnings.length === 0) {
    warningsEl.hidden = true;
    return;
  }
  warningsEl.hidden = false;
  const heading = document.createElement("h3");
  heading.textContent = `${warnings.length} warning${warnings.length === 1 ? "" : "s"}`;
  warningsEl.appendChild(heading);
  const ul = document.createElement("ul");
  for (const w of warnings) {
    const li = document.createElement("li");
    li.textContent = w;
    ul.appendChild(li);
  }
  warningsEl.appendChild(ul);
}

for (const btn of tabBtns) {
  btn.addEventListener("click", () => {
    const target = (btn.dataset.tab ?? "uxml") as TabKey;
    for (const b of tabBtns) b.classList.toggle("active", b === btn);
    for (const key of Object.keys(panes) as TabKey[]) {
      panes[key].hidden = key !== target;
    }
  });
}

exportBtn.addEventListener("click", () => {
  if (!current) return;
  setExportLabel("Exporting…");
  exportBtn.disabled = true;
  parent.postMessage(
    { pluginMessage: { type: "export-request", nodeId: current.id } },
    "*",
  );
});

function handleExportResult(payload: ExportPayload | null) {
  if (!payload) {
    setExportLabel("Export failed");
    exportBtn.disabled = false;
    return;
  }
  const zipped = bundleZip(payload);
  triggerDownload(zipped, `${payload.filename}.zip`);
  setExportLabel("Exported ✓");
  setTimeout(() => {
    setExportLabel("Export UXML + USS");
    exportBtn.disabled = false;
  }, 1500);
}

function bundleZip(payload: ExportPayload): Uint8Array {
  const files: Record<string, Uint8Array> = {
    [`${payload.filename}.uxml`]: strToU8(payload.uxml),
    [`${payload.filename}.uss`]: strToU8(payload.uss),
    [`${payload.filename}.hrstrings`]: strToU8(payload.hrstrings),
    "README.md": strToU8(payload.readme),
  };
  for (const a of payload.assets) {
    files[a.path] = a.bytes;
  }
  return zipSync(files);
}

function triggerDownload(bytes: Uint8Array, filename: string) {
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([buffer], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function setExportLabel(text: string) {
  exportBtn.textContent = text;
}
