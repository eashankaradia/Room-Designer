"use client";

import * as React from "react";
import clsx from "clsx";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import * as SelectPrimitive from "@radix-ui/react-select";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as SliderPrimitive from "@radix-ui/react-slider";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Check, ChevronDown, ChevronUp, Minus, X } from "lucide-react";
import { useFold } from "@/lib/store/foldStore";

export const cx = clsx;

/* ---------------------------------- Button --------------------------------- */

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize }
>(({ variant = "secondary", size = "md", className, ...props }, ref) => (
  <button
    ref={ref}
    className={cx(
      // Long labels wrap inside the button instead of spilling out of it.
      "inline-flex max-w-full min-w-0 items-center justify-center gap-1.5 rounded-lg text-center font-medium leading-tight transition-colors select-none [&>svg]:shrink-0",
      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
      "disabled:opacity-45 disabled:pointer-events-none",
      size === "sm" ? "min-h-7 px-2.5 py-1 text-[12.5px]" : "min-h-9 px-3.5 py-1.5 text-[13px]",
      variant === "primary" && "bg-ink text-canvas hover:bg-ink-soft",
      variant === "secondary" && "bg-surface border border-line text-ink hover:border-line-strong hover:bg-white shadow-[0_1px_1px_rgb(42_39_36/0.03)]",
      variant === "ghost" && "text-ink-soft hover:bg-panel hover:text-ink",
      variant === "danger" && "bg-surface border border-line text-danger hover:border-danger/40 hover:bg-danger/5",
      className,
    )}
    {...props}
  />
));
Button.displayName = "Button";

export const IconButton = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean; size?: "sm" | "md" }
>(({ label, active, size = "md", className, children, ...props }, ref) => (
  <Tooltip content={label}>
    <button
      ref={ref}
      aria-label={label}
      aria-pressed={active}
      className={cx(
        "inline-flex items-center justify-center rounded-lg transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
        "disabled:opacity-40 disabled:pointer-events-none",
        size === "sm" ? "h-7 w-7" : "h-8 w-8",
        active ? "bg-ink text-canvas" : "text-ink-soft hover:bg-panel hover:text-ink",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  </Tooltip>
));
IconButton.displayName = "IconButton";

/* --------------------------------- Tooltip --------------------------------- */

/** Press and hold on a touch screen for this long to see a button's label. */
const LONG_PRESS_MS = 450;

export function Tooltip({ content, children, side = "bottom" }: { content: React.ReactNode; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  // Hover opens it with a mouse; on touch screens, a long press shows the label
  // (and that press doesn't also press the button).
  const [open, setOpen] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hide = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = React.useRef(false);
  const start = React.useRef<{ x: number; y: number } | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  React.useEffect(() => () => {
    clear();
    if (hide.current) clearTimeout(hide.current);
  }, []);
  return (
    <TooltipPrimitive.Root delayDuration={350} open={open} onOpenChange={setOpen}>
      <TooltipPrimitive.Trigger
        asChild
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") return;
          held.current = false;
          start.current = { x: e.clientX, y: e.clientY };
          clear();
          timer.current = setTimeout(() => {
            held.current = true;
            setOpen(true);
            if (hide.current) clearTimeout(hide.current);
            hide.current = setTimeout(() => setOpen(false), 1800);
          }, LONG_PRESS_MS);
        }}
        onPointerMove={(e) => {
          if (!start.current || e.pointerType === "mouse") return;
          if (Math.abs(e.clientX - start.current.x) + Math.abs(e.clientY - start.current.y) > 10) clear();
        }}
        onPointerUp={clear}
        onPointerCancel={clear}
        onContextMenu={(e) => {
          if (held.current || timer.current) e.preventDefault();
        }}
        onClickCapture={(e) => {
          if (held.current) {
            held.current = false;
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {children}
      </TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          className="z-50 rounded-md bg-ink px-2 py-1 text-[11.5px] text-canvas shadow-float max-w-64"
        >
          {content}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

export const TooltipProvider = TooltipPrimitive.Provider;

/* ---------------------------------- Fields --------------------------------- */

export function FieldLabel({ children, htmlFor, hint }: { children: React.ReactNode; htmlFor?: string; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 flex items-baseline justify-between text-[11.5px] font-medium text-ink-soft">
      <span>{children}</span>
      {hint && <span className="font-normal text-muted">{hint}</span>}
    </label>
  );
}

export const inputBase =
  "h-8 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none transition-colors placeholder:text-muted/70 hover:border-line-strong focus:border-accent focus:ring-2 focus:ring-accent/15 disabled:opacity-55 disabled:bg-panel";

export const TextInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => <input ref={ref} className={cx(inputBase, className)} {...props} />,
);
TextInput.displayName = "TextInput";

/**
 * Numeric input that commits on Enter / blur. Invalid or out-of-range values are
 * rejected with an inline message and never silently clamped.
 */
export function NumberField({
  label,
  value,
  onCommit,
  unit = "cm",
  min,
  max,
  step = 1,
  disabled,
  hint,
  id,
  validate,
}: {
  label?: string;
  value: number;
  onCommit: (v: number) => void;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  hint?: string;
  id?: string;
  validate?: (v: number) => string | null;
}) {
  const autoId = React.useId();
  const inputId = id ?? autoId;
  const [draft, setDraft] = React.useState<string>(formatNumber(value));
  const [error, setError] = React.useState<string | null>(null);
  const focused = React.useRef(false);

  React.useEffect(() => {
    if (!focused.current) {
      setDraft(formatNumber(value));
      setError(null);
    }
  }, [value]);

  const commit = () => {
    const parsed = Number(draft.replace(",", "."));
    if (draft.trim() === "" || !Number.isFinite(parsed)) {
      setError("Enter a number");
      return;
    }
    if (min !== undefined && parsed < min) return setError(`Minimum ${min}${unit ? " " + unit : ""}`);
    if (max !== undefined && parsed > max) return setError(`Maximum ${max}${unit ? " " + unit : ""}`);
    const custom = validate?.(parsed);
    if (custom) return setError(custom);
    setError(null);
    if (parsed !== value) onCommit(parsed);
    setDraft(formatNumber(parsed));
  };

  return (
    <div>
      {label && (
        <FieldLabel htmlFor={inputId} hint={hint}>
          {label}
        </FieldLabel>
      )}
      <div className="relative">
        <input
          id={inputId}
          type="text"
          inputMode="decimal"
          disabled={disabled}
          value={draft}
          aria-invalid={!!error}
          onFocus={(e) => {
            focused.current = true;
            e.target.select();
          }}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            focused.current = false;
            commit();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              // blur commits; committing here as well would record two undo steps
              (e.target as HTMLInputElement).blur();
            } else if (e.key === "Escape") {
              setDraft(formatNumber(value));
              setError(null);
              (e.target as HTMLInputElement).blur();
            } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              const base = Number(draft) || 0;
              const delta = (e.key === "ArrowUp" ? 1 : -1) * step * (e.shiftKey ? 10 : 1);
              setDraft(formatNumber(base + delta));
            }
          }}
          className={cx(inputBase, "pr-9 tabular-nums", error && "border-danger focus:border-danger focus:ring-danger/15")}
        />
        {unit && (
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11.5px] text-muted">{unit}</span>
        )}
      </div>
      {error && <p className="mt-1 text-[11px] text-danger">{error}</p>}
    </div>
  );
}

function formatNumber(v: number) {
  return Number.isFinite(v) ? String(Math.round(v * 100) / 100) : "";
}

/* ---------------------------------- Select --------------------------------- */

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  swatch?: string;
  group?: string;
}

export function Select<T extends string>({
  label,
  value,
  onChange,
  options,
  disabled,
  ariaLabel,
  placeholder,
}: {
  label?: string;
  value: T;
  onChange: (v: T) => void;
  options: SelectOption<T>[];
  disabled?: boolean;
  ariaLabel?: string;
  placeholder?: string;
}) {
  const current = options.find((o) => o.value === value);
  const groups = Array.from(new Set(options.map((o) => o.group ?? "")));
  return (
    <div>
      {label && <FieldLabel>{label}</FieldLabel>}
      <SelectPrimitive.Root value={value} onValueChange={(v) => onChange(v as T)} disabled={disabled}>
        <SelectPrimitive.Trigger
          aria-label={ariaLabel ?? label}
          className={cx(inputBase, "flex items-center justify-between gap-2 text-left")}
        >
          <span className="flex min-w-0 items-center gap-2">
            {current?.swatch && <span className="h-3.5 w-3.5 shrink-0 rounded-sm border border-black/10" style={{ background: current.swatch }} />}
            <span className="truncate">
              <SelectPrimitive.Value placeholder={placeholder} />
            </span>
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted" />
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={4}
            className="z-50 max-h-80 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-line bg-surface p-1 shadow-float"
          >
            <SelectPrimitive.Viewport>
              {groups.map((g) => (
                <SelectPrimitive.Group key={g}>
                  {g && <SelectPrimitive.Label className="label-caps px-2 pb-1 pt-2">{g}</SelectPrimitive.Label>}
                  {options
                    .filter((o) => (o.group ?? "") === g)
                    .map((o) => (
                      <SelectPrimitive.Item
                        key={o.value}
                        value={o.value}
                        className="relative flex h-8 cursor-pointer select-none items-center gap-2 rounded-md pl-2 pr-7 text-[13px] outline-none data-[highlighted]:bg-panel"
                      >
                        {o.swatch && <span className="h-3.5 w-3.5 rounded-sm border border-black/10" style={{ background: o.swatch }} />}
                        <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                        <SelectPrimitive.ItemIndicator className="absolute right-2">
                          <Check className="h-3.5 w-3.5 text-accent" />
                        </SelectPrimitive.ItemIndicator>
                      </SelectPrimitive.Item>
                    ))}
                </SelectPrimitive.Group>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </div>
  );
}

/* ---------------------------------- Switch --------------------------------- */

export function Switch({ checked, onChange, label, disabled, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; description?: string }) {
  const id = React.useId();
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-[13px] text-ink">{label}</span>
        {description && <span className="block text-[11.5px] text-muted">{description}</span>}
      </label>
      <SwitchPrimitive.Root
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        className="relative h-[18px] w-8 shrink-0 rounded-full bg-line-strong transition-colors data-[state=checked]:bg-ink disabled:opacity-50"
      >
        <SwitchPrimitive.Thumb className="block h-3.5 w-3.5 translate-x-0.5 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[16px]" />
      </SwitchPrimitive.Root>
    </div>
  );
}

/* ---------------------------------- Slider --------------------------------- */

export function Slider({ value, onChange, min, max, step = 1, label, format }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; label: string; format?: (v: number) => string }) {
  return (
    <div>
      <FieldLabel hint={format ? format(value) : String(value)}>{label}</FieldLabel>
      <SliderPrimitive.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v)}
        className="relative flex h-5 w-full touch-none select-none items-center"
        aria-label={label}
      >
        <SliderPrimitive.Track className="relative h-1 grow rounded-full bg-line">
          <SliderPrimitive.Range className="absolute h-full rounded-full bg-taupe" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb className="block h-3.5 w-3.5 rounded-full border border-line-strong bg-white shadow focus-visible:outline-2 focus-visible:outline-accent" />
      </SliderPrimitive.Root>
    </div>
  );
}

/* ------------------------------- Segmented ------------------------------- */

export function Segmented<T extends string>({ value, onChange, options, ariaLabel }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: React.ReactNode; title?: string }>; ariaLabel: string }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex rounded-lg border border-line bg-panel p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          // inside a form, choosing isn't sending it
          type="button"
          role="radio"
          aria-checked={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cx(
            "h-7 rounded-md px-2.5 text-[12.5px] font-medium transition-colors",
            value === o.value ? "bg-surface text-ink shadow-soft" : "text-ink-soft hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* --------------------------------- Colour --------------------------------- */

export const PAINT_SWATCHES = [
  { name: "Chalk white", hex: "#f5f2ec" },
  { name: "Warm linen", hex: "#ece6dc" },
  { name: "Soft stone", hex: "#ddd4c6" },
  { name: "Mushroom", hex: "#bcae9c" },
  { name: "Taupe", hex: "#9c8c7a" },
  { name: "Sage", hex: "#b7bea8" },
  { name: "Dusty blue", hex: "#a9b6bd" },
  { name: "Plaster pink", hex: "#e3c9bb" },
  { name: "Ochre", hex: "#c99d5b" },
  { name: "Olive", hex: "#7f7a5a" },
  { name: "Inky blue", hex: "#3d4a57" },
  { name: "Charcoal", hex: "#4a4642" },
];

/** Furniture and accessory colours, grouped: fabrics, woods, metals, paints and plant greens. */
export const ITEM_SWATCH_GROUPS: Array<{ name: string; swatches: Array<{ name: string; hex: string }> }> = [
  { name: "Whites & neutrals", swatches: [
    { name: "Pure white", hex: "#f7f6f2" }, { name: "Chalk white", hex: "#f5f2ec" }, { name: "Ivory", hex: "#efe7d6" }, { name: "Warm linen", hex: "#ece6dc" },
    { name: "Oatmeal", hex: "#d9cdb8" }, { name: "Soft stone", hex: "#ddd4c6" }, { name: "Mushroom", hex: "#bcae9c" }, { name: "Taupe", hex: "#9c8c7a" },
    { name: "Dove grey", hex: "#c9c7c2" }, { name: "Pebble grey", hex: "#a8a49c" }, { name: "Slate grey", hex: "#6e6c69" }, { name: "Charcoal", hex: "#4a4642" },
  ] },
  { name: "Woods", swatches: [
    { name: "Birch", hex: "#e2cfa9" }, { name: "Ash", hex: "#d6bf98" }, { name: "Pine", hex: "#d4a96a" }, { name: "Light oak", hex: "#c9a275" },
    { name: "Oak", hex: "#b58d62" }, { name: "Teak", hex: "#9a6b3f" }, { name: "Cherry", hex: "#8a4b32" }, { name: "Mahogany", hex: "#6a3426" },
    { name: "Walnut", hex: "#6b4a33" }, { name: "Smoked oak", hex: "#5a4636" }, { name: "Wenge", hex: "#3e2f26" }, { name: "Ebony", hex: "#2a2420" },
  ] },
  { name: "Metals & black", swatches: [
    { name: "Chrome", hex: "#d4d6d8" }, { name: "Brushed steel", hex: "#b9bcc0" }, { name: "Nickel", hex: "#a7a39a" }, { name: "Brass", hex: "#b8934f" },
    { name: "Gold", hex: "#c9a64a" }, { name: "Copper", hex: "#b06a45" }, { name: "Bronze", hex: "#7c5b3c" }, { name: "Gunmetal", hex: "#4b4e52" },
    { name: "Matt black", hex: "#2d2a27" }, { name: "Jet black", hex: "#151515" }, { name: "Graphite", hex: "#3b3d42" }, { name: "Pewter", hex: "#8a8a86" },
  ] },
  { name: "Greens", swatches: [
    { name: "Mint", hex: "#c5dcc8" }, { name: "Sage", hex: "#9aa38a" }, { name: "Eucalyptus", hex: "#8fa598" }, { name: "Olive", hex: "#7f7a5a" },
    { name: "Moss", hex: "#6b7445" }, { name: "Fern", hex: "#5a8a36" }, { name: "Leaf green", hex: "#466a30" }, { name: "Forest", hex: "#2f5a2a" },
    { name: "Bottle green", hex: "#284236" }, { name: "Emerald", hex: "#1f6b4f" }, { name: "Teal", hex: "#2f6b6b" }, { name: "Silver green", hex: "#7d8c68" },
  ] },
  { name: "Blues", swatches: [
    { name: "Duck egg", hex: "#c4d6d3" }, { name: "Powder blue", hex: "#b9cad8" }, { name: "Dusty blue", hex: "#a9b6bd" }, { name: "Cornflower", hex: "#7c95c4" },
    { name: "Denim", hex: "#5a7696" }, { name: "Petrol", hex: "#2e5566" }, { name: "Cobalt", hex: "#2c4d8f" }, { name: "Navy", hex: "#263248" },
    { name: "Inky blue", hex: "#3d4a57" }, { name: "Midnight", hex: "#1d2433" }, { name: "Aqua", hex: "#6fb3b0" }, { name: "Stone blue", hex: "#8592a0" },
  ] },
  { name: "Pinks, reds & purples", swatches: [
    { name: "Blush", hex: "#ecd3cb" }, { name: "Plaster pink", hex: "#e3c9bb" }, { name: "Dusky rose", hex: "#c48e8b" }, { name: "Coral", hex: "#de7f6b" },
    { name: "Terracotta", hex: "#b5653d" }, { name: "Rust", hex: "#a2512f" }, { name: "Brick red", hex: "#8e3b2e" }, { name: "Burgundy", hex: "#6a2532" },
    { name: "Plum", hex: "#5e3448" }, { name: "Aubergine", hex: "#3f2a3a" }, { name: "Lilac", hex: "#b9a8c9" }, { name: "Heather", hex: "#8f7f9b" },
  ] },
  { name: "Yellows & oranges", swatches: [
    { name: "Butter", hex: "#f1e2a6" }, { name: "Straw", hex: "#e2cd8c" }, { name: "Mustard", hex: "#c99a2e" }, { name: "Ochre", hex: "#c99d5b" },
    { name: "Saffron", hex: "#e0a33a" }, { name: "Tangerine", hex: "#e07b39" }, { name: "Burnt orange", hex: "#b85b2a" }, { name: "Caramel", hex: "#b07a46" },
    { name: "Camel", hex: "#c19a6b" }, { name: "Tan leather", hex: "#9b6a43" }, { name: "Cognac", hex: "#7f4a2a" }, { name: "Chocolate", hex: "#4e3326" },
  ] },
];

export function ColorField({ label, value, onChange, disabled, palette = "paint", nearby }: { label?: string; value: string; onChange: (hex: string) => void; disabled?: boolean; palette?: "paint" | "items" | "none"; nearby?: string[] }) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  const commit = (hex: string) => {
    if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
      if (hex.toLowerCase() !== value.toLowerCase()) onChange(hex.toLowerCase());
    }
    else setDraft(value);
  };
  return (
    <div>
      {label && <FieldLabel>{label}</FieldLabel>}
      <div className="flex items-center gap-2">
        <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-line" style={{ background: value }}>
          <input
            type="color"
            aria-label={`${label ?? "Colour"} picker`}
            disabled={disabled}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
        <input
          aria-label={`${label ?? "Colour"} hex`}
          className={cx(inputBase, "font-mono text-[12px] uppercase")}
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => commit(draft)}
          onKeyDown={(e) => e.key === "Enter" && commit(draft)}
        />
      </div>
      {palette === "none" ? null : palette === "paint" ? (
        <SwatchGrid swatches={PAINT_SWATCHES} value={value} onChange={onChange} disabled={disabled} />
      ) : (
        <div className="mt-2 space-y-1.5" data-testid="item-swatches">
          {nearby && nearby.length > 0 && (
            <div>
              <p className="mb-0.5 text-[10.5px] text-muted">Used in this room</p>
              <SwatchGrid swatches={nearby.slice(0, 12).map((hex) => ({ name: `Match ${hex}`, hex }))} value={value} onChange={onChange} disabled={disabled} />
            </div>
          )}
          {ITEM_SWATCH_GROUPS.map((g) => (
            <div key={g.name}>
              <p className="mb-0.5 text-[10.5px] text-muted">{g.name}</p>
              <SwatchGrid swatches={g.swatches} value={value} onChange={onChange} disabled={disabled} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SwatchGrid({ swatches, value, onChange, disabled }: { swatches: Array<{ name: string; hex: string }>; value: string; onChange: (hex: string) => void; disabled?: boolean }) {
  return (
    <div className="mt-1 grid grid-cols-12 gap-1">
      {swatches.map((s) => (
        <Tooltip key={s.hex} content={s.name}>
          <button
            disabled={disabled}
            aria-label={s.name}
            onClick={() => onChange(s.hex)}
            className={cx("aspect-square rounded-[4px] border border-black/10 transition-transform hover:scale-110", value.toLowerCase() === s.hex.toLowerCase() && "ring-2 ring-accent ring-offset-1")}
            style={{ background: s.hex }}
          />
        </Tooltip>
      ))}
    </div>
  );
}

/* --------------------------------- Layout -------------------------------- */

/**
 * A panel section. One with a title folds shut when its title is tapped, and
 * stays folded (on this device) until opened again. `fold` names it when the
 * title alone isn't enough; `fixed` keeps it open.
 */
export function Section({ title, children, action, className, fold, fixed }: { title?: string; children: React.ReactNode; action?: React.ReactNode; className?: string; fold?: string; fixed?: boolean }) {
  const key = title && !fixed ? `section:${fold ?? title}` : undefined;
  const { folded, toggle } = useFold(key);
  return (
    <section className={cx("border-b border-line px-4 py-4 last:border-b-0", folded && "py-3", className)} data-folded={folded || undefined}>
      {(title || action) && (
        <div className={cx("flex items-center justify-between gap-2", !folded && "mb-3")}>
          {title &&
            (key ? (
              <button type="button" onClick={toggle} aria-expanded={!folded} className="group -my-1 flex min-w-0 flex-1 items-center gap-1.5 rounded py-1 text-left" data-testid="section-fold">
                <ChevronDown className={cx("h-3.5 w-3.5 shrink-0 text-muted transition-transform group-hover:text-ink", folded && "-rotate-90")} />
                <h3 className="label-caps truncate group-hover:text-ink">{title}</h3>
              </button>
            ) : (
              <h3 className="label-caps">{title}</h3>
            ))}
          {action}
        </div>
      )}
      {!folded && children}
    </section>
  );
}

/** A smaller fold inside a section, e.g. one wall's features. */
export function Subsection({ title, children, fold, onTitle, className }: { title: React.ReactNode; children: React.ReactNode; fold: string; onTitle?: () => void; className?: string }) {
  const { folded, toggle } = useFold(`sub:${fold}`);
  return (
    <div className={className} data-folded={folded || undefined}>
      <div className={cx("flex items-center gap-1", !folded && "mb-1")}>
        <button type="button" onClick={toggle} aria-expanded={!folded} aria-label={folded ? "Open" : "Fold"} className="-ml-0.5 rounded p-0.5 text-muted hover:text-ink" data-testid="subsection-fold">
          <ChevronDown className={cx("h-3 w-3 transition-transform", folded && "-rotate-90")} />
        </button>
        <button type="button" onClick={onTitle ?? toggle} className="min-w-0 truncate text-left text-[11.5px] font-medium text-muted hover:text-ink">
          {title}
        </button>
      </div>
      {!folded && children}
    </div>
  );
}

/* ----------------------------- Floating panels ----------------------------- */

/** Folds a floating panel down to a small chip, so the room behind it can be seen. */
export function MinimiseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <IconButton size="sm" label={label} onClick={onClick} data-testid="minimise-panel">
      <Minus className="h-3.5 w-3.5" />
    </IconButton>
  );
}

/** What a minimised floating panel leaves behind: a small chip that opens it again, and an optional close. */
export function MinimisedChip({ title, onExpand, onClose, closeLabel = "Close", icon, testId }: { title: string; onExpand: () => void; onClose?: () => void; closeLabel?: string; icon?: React.ReactNode; testId?: string }) {
  return (
    <div className="pointer-events-auto inline-flex max-w-[calc(100vw-1.5rem)] items-center gap-0.5 rounded-full border border-line bg-surface/95 p-0.5 shadow-soft backdrop-blur" data-testid={testId}>
      <button
        onClick={onExpand}
        aria-label={`Show ${title.toLowerCase()}`}
        data-testid="expand-panel"
        className="inline-flex min-h-7 min-w-0 items-center gap-1.5 rounded-full py-1 pl-2.5 pr-2 text-[12px] font-medium text-ink hover:bg-panel focus-visible:outline-2 focus-visible:outline-accent [&>svg]:shrink-0"
      >
        {icon}
        <span className="truncate">{title}</span>
        <ChevronUp className="h-3.5 w-3.5 text-muted" />
      </button>
      {onClose && (
        <IconButton size="sm" label={closeLabel} onClick={onClose} className="rounded-full">
          <X className="h-3.5 w-3.5" />
        </IconButton>
      )}
    </div>
  );
}

/* --------------------------------- Dialog -------------------------------- */

export function Dialog({ open, onOpenChange, title, description, children, width = "max-w-lg" }: { open: boolean; onOpenChange: (v: boolean) => void; title: string; description?: string; children: React.ReactNode; width?: string }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-ink/25 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          className={cx("fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-float", width)}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <DialogPrimitive.Title className="break-words font-display text-[22px] font-medium text-ink">{title}</DialogPrimitive.Title>
              {description && <DialogPrimitive.Description className="mt-1 text-[13px] text-muted">{description}</DialogPrimitive.Description>}
            </div>
            <DialogPrimitive.Close className="rounded-md p-1 text-muted hover:bg-panel hover:text-ink" aria-label="Close">
              <X className="h-4 w-4" />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "warn" | "danger" | "accent" }) {
  return (
    <span
      className={cx(
        "inline-flex h-[18px] items-center rounded-full px-1.5 text-[10.5px] font-semibold",
        tone === "neutral" && "bg-panel text-muted",
        tone === "warn" && "bg-warn/12 text-warn",
        tone === "danger" && "bg-danger/10 text-danger",
        tone === "accent" && "bg-accent-soft text-accent",
      )}
    >
      {children}
    </span>
  );
}
