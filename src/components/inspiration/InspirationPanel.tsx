"use client";

import * as React from "react";
import { ExternalLink, ImagePlus, Link2, Loader2, Maximize2, Trash2 } from "lucide-react";
import { Badge, Button, Dialog, Section, Segmented, Subsection, Select, TextInput, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { deleteImage, saveImage } from "@/lib/images";
import { roomOptions } from "@/lib/house";
import { proxiedImage } from "@/lib/products/library";
import type { LinkPreview } from "@/lib/inspiration/preview";
import type { InspirationPin } from "@/lib/types";
import { useImageUrl } from "../reference/ReferencesPanel";

const SOURCE_LABEL: Record<InspirationPin["source"], string> = {
  pinterest: "Pinterest",
  instagram: "Instagram",
  web: "Web",
  upload: "Screenshot",
};

/** Save our own copy of a post's picture, so it stays when the post's image link expires. */
async function copyImage(imageUrl: string): Promise<string | undefined> {
  try {
    const res = await fetch(proxiedImage(imageUrl));
    if (!res.ok) return undefined;
    return await saveImage(await res.blob());
  } catch {
    return undefined;
  }
}

export function usePinImage(pin: InspirationPin) {
  const stored = useImageUrl(pin.imageKey);
  if (pin.imageKey) return stored;
  return pin.imageUrl ? proxiedImage(pin.imageUrl) : null;
}

type Filter = "room" | "home";

export function InspirationPanel() {
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  const allPins = useProjectStore((s) => s.inspiration);
  const rooms = useProjectStore((s) => s.rooms);
  const room = rooms.find((r) => r.id === activeRoomId) ?? null;
  const [filter, setFilter] = React.useState<Filter>("home");
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [board, setBoard] = React.useState(false);

  if (!activeProjectId) return <p className="p-4 text-[12.5px] text-muted">Create a home to start saving inspiration.</p>;
  const homePins = allPins.filter((p) => p.projectId === activeProjectId);
  const pins = filter === "room" && room ? homePins.filter((p) => p.roomId === room.id) : homePins;
  const open = homePins.find((p) => p.id === openId) ?? null;

  return (
    <div>
      <Section
        title="Inspiration"
        action={
          homePins.length > 0 ? (
            <Button size="sm" onClick={() => setBoard(true)}>
              <Maximize2 className="h-3.5 w-3.5" /> Board
            </Button>
          ) : undefined
        }
      >
        <AddPin projectId={activeProjectId} roomId={filter === "room" ? room?.id ?? null : null} onAdded={setOpenId} />
      </Section>
      <Section>
        {room && (
          <div className="mb-3">
            <Segmented
              ariaLabel="Show inspiration for"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "home", label: "Whole home" },
                { value: "room", label: room.name },
              ]}
            />
          </div>
        )}
        {pins.length === 0 ? (
          <p className="text-[12px] text-muted">
            {homePins.length === 0
              ? "Paste a link to a Pinterest pin, an Instagram post or any page, or add a screenshot. Saved posts stay here with your note, and you can tag them to a room."
              : "Nothing saved for this room yet."}
          </p>
        ) : (
          <PinGrid pins={pins} onOpen={setOpenId} />
        )}
      </Section>
      <Dialog open={board} onOpenChange={setBoard} title="Inspiration board" description={`${homePins.length} saved`} width="max-w-5xl">
        <BoardGrid pins={homePins} onOpen={setOpenId} />
      </Dialog>
      {open && <PinDialog pin={open} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function AddPin({ projectId, roomId, onAdded }: { projectId: string; roomId: string | null; onAdded: (id: string) => void }) {
  const addPin = useProjectStore((s) => s.addPin);
  const [url, setUrl] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);

  const saveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const link = url.trim();
    if (!link) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/inspiration/preview?url=${encodeURIComponent(link)}`);
      const data = (await res.json()) as LinkPreview & { error?: string };
      if (!res.ok) {
        setMessage(data.error ?? "That link couldn't be saved.");
        return;
      }
      const imageKey = data.imageUrl ? await copyImage(data.imageUrl) : undefined;
      const id = addPin({
        projectId,
        roomId,
        url: data.url,
        source: data.source,
        title: data.title,
        author: data.author,
        imageKey,
        imageUrl: imageKey ? undefined : data.imageUrl,
      });
      setUrl("");
      if (data.note) setMessage(data.note);
      // Without a picture, open the pin so a screenshot can be added straight away.
      if (!data.imageUrl) onAdded(id);
    } catch {
      setMessage("That link couldn't be read just now. Try again, or add a screenshot.");
    } finally {
      setBusy(false);
    }
  };

  const saveFiles = async (files: Iterable<File>) => {
    setMessage(null);
    for (const file of files) {
      try {
        const imageKey = await saveImage(file);
        addPin({ projectId, roomId, url: "", source: "upload", title: file.name && file.name !== "image.png" ? file.name.replace(/\.[^.]+$/, "") : undefined, imageKey });
      } catch (err) {
        setMessage(err instanceof Error ? err.message : "That picture couldn't be saved.");
      }
    }
  };

  return (
    <div className="space-y-2">
      <form onSubmit={saveLink} className="flex gap-2">
        <TextInput
          aria-label="Pinterest, Instagram or web link"
          placeholder="Paste a Pinterest or Instagram link"
          value={url}
          inputMode="url"
          onChange={(e) => setUrl(e.target.value)}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
            if (files.length) {
              e.preventDefault();
              saveFiles(files);
            }
          }}
          className="min-w-0 flex-1"
        />
        <Button type="submit" variant="primary" size="sm" disabled={busy || !url.trim()} aria-label="Save link">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />} Save
        </Button>
      </form>
      <Button size="sm" onClick={() => fileInput.current?.click()}>
        <ImagePlus className="h-3.5 w-3.5" /> Add screenshot
      </Button>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        aria-label="Screenshot files"
        className="hidden"
        onChange={(e) => {
          saveFiles(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      {message && <p className="text-[12px] text-ink-soft" role="status">{message}</p>}
    </div>
  );
}

function PinThumb({ pin, onOpen, large }: { pin: InspirationPin; onOpen: (id: string) => void; large?: boolean }) {
  const img = usePinImage(pin);
  const label = pin.title || pin.note || SOURCE_LABEL[pin.source];
  return (
    <button
      onClick={() => onOpen(pin.id)}
      aria-label={`Open ${label}`}
      className="group mb-2 block w-full break-inside-avoid overflow-hidden rounded-lg border border-line bg-surface text-left hover:border-accent"
    >
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="block w-full" loading="lazy" />
      ) : (
        <div className={cx("flex items-center justify-center bg-panel px-2 text-center text-[11px] text-muted", large ? "aspect-[3/4]" : "aspect-square")}>
          No picture yet
        </div>
      )}
      <div className="flex items-center gap-1 px-1.5 py-1">
        <span className="flex-1 truncate text-[11px] text-ink-soft">{label}</span>
        <span className="text-[10px] text-muted">{SOURCE_LABEL[pin.source]}</span>
      </div>
    </button>
  );
}

function PinGrid({ pins, onOpen }: { pins: InspirationPin[]; onOpen: (id: string) => void }) {
  return (
    <div className="columns-2 gap-2" data-testid="inspiration-grid">
      {pins.map((p) => (
        <PinThumb key={p.id} pin={p} onOpen={onOpen} />
      ))}
    </div>
  );
}

function BoardGrid({ pins, onOpen }: { pins: InspirationPin[]; onOpen: (id: string) => void }) {
  const rooms = useProjectStore((s) => s.rooms);
  const groups = new Map<string | null, InspirationPin[]>();
  for (const p of pins) groups.set(p.roomId, [...(groups.get(p.roomId) ?? []), p]);
  const order = [...groups.keys()].sort((a, b) => (a === null ? 1 : b === null ? -1 : 0));
  return (
    <div className="space-y-5">
      {order.map((key) => (
        <Subsection key={key ?? "home"} fold={`inspiration:${key ?? "home"}`} title={key ? rooms.find((r) => r.id === key)?.name ?? "Room" : "Whole home"}>
          <div className="columns-2 gap-2 sm:columns-3 lg:columns-4">
            {groups.get(key)!.map((p) => (
              <PinThumb key={p.id} pin={p} onOpen={onOpen} large />
            ))}
          </div>
        </Subsection>
      ))}
    </div>
  );
}

function PinDialog({ pin, onClose }: { pin: InspirationPin; onClose: () => void }) {
  const { updatePin, deletePin, addPhoto } = useProjectStore.getState();
  const rooms = useProjectStore((s) => s.rooms).filter((r) => r.projectId === pin.projectId);
  const img = usePinImage(pin);
  const [note, setNote] = React.useState(pin.note ?? "");
  const [done, setDone] = React.useState<string | null>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const room = rooms.find((r) => r.id === pin.roomId);

  const replacePicture = async (file: File | undefined) => {
    if (!file) return;
    try {
      const imageKey = await saveImage(file);
      if (pin.imageKey) await deleteImage(pin.imageKey);
      updatePin(pin.id, { imageKey, imageUrl: undefined });
    } catch (e) {
      setDone(e instanceof Error ? e.message : "That picture couldn't be saved.");
    }
  };

  const useAsReference = async () => {
    if (!room) return;
    let key = pin.imageKey;
    // Room photos need their own copy, so deleting either one leaves the other.
    if (key) {
      const url = img ? await fetch(img).then((r) => r.blob()).catch(() => null) : null;
      key = url ? await saveImage(url).catch(() => undefined) : undefined;
    } else if (pin.imageUrl) key = await copyImage(pin.imageUrl);
    if (!key) return setDone("The picture couldn't be copied.");
    addPhoto(room.id, { imageKey: key, name: pin.title || "Inspiration" });
    setDone(`Added to ${room.name}'s reference images.`);
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title={pin.title || "Saved inspiration"} description={[SOURCE_LABEL[pin.source], pin.author].filter(Boolean).join(" · ")} width="max-w-2xl">
      <div className="space-y-4">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt={pin.title ?? "Inspiration"} className="max-h-[55vh] w-full rounded-lg bg-panel object-contain" />
        ) : (
          <div className="rounded-lg bg-panel p-6 text-center text-[13px] text-muted">
            No picture yet. Add a screenshot of the post.
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => fileInput.current?.click()}>
            <ImagePlus className="h-3.5 w-3.5" /> {img ? "Replace picture" : "Add screenshot"}
          </Button>
          <input ref={fileInput} type="file" accept="image/*" className="hidden" aria-label="Picture file" onChange={(e) => { replacePicture(e.target.files?.[0]); e.target.value = ""; }} />
          {pin.url && (
            <a href={pin.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-[12.5px] text-ink-soft hover:bg-panel">
              <ExternalLink className="h-3.5 w-3.5" /> Open original
            </a>
          )}
          {room && img && (
            <Button size="sm" onClick={useAsReference}>
              Use as {room.name} reference
            </Button>
          )}
        </div>
        <Select
          label="Room"
          value={pin.roomId ?? "home"}
          onChange={(v) => updatePin(pin.id, { roomId: v === "home" ? null : v })}
          options={[{ value: "home", label: "Whole home" }, ...roomOptions(rooms)]}
        />
        <label className="block">
          <span className="mb-1 block text-[12px] font-medium text-ink-soft">Note</span>
          <textarea
            aria-label="Note"
            value={note}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => note !== (pin.note ?? "") && updatePin(pin.id, { note: note.trim() || undefined })}
            placeholder="What do you like about it? The colour, the shelving, the lamp…"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
          />
        </label>
        {done && <p className="text-[12px] text-ink-soft" role="status">{done}</p>}
        <div className="flex items-center justify-between border-t border-line pt-3">
          <Badge>{new Date(pin.createdAt).toLocaleDateString()}</Badge>
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
              deletePin(pin.id);
              onClose();
              if (pin.imageKey) await deleteImage(pin.imageKey);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
