import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApp } from "@/context/AppContext";
import { FONT_OPTIONS } from "@/lib/settings";
import { PALETTES } from "@/lib/composition";
import { BLOCK_COLUMNS_MAX, BLOCK_COLUMNS_MIN, clampBlockColumns } from "@/lib/wrap";

const CONNECTOR_OPTIONS = [
  ["gray", "Gray 50%", "#808080"],
  ["black", "Black", "#000000"],
  ["none", "None", "transparent"],
];

const PALETTE_OPTIONS = [
  ["original", "Original"],
  ["pastel", "Pastel"],
  ["high_contrast", "High contrast"],
];

// Presentation only: red, blue and yellow change; white, black, gaps and the non-standard pattern never do.
const ColourSettings = ({ s, set }) => (
  <div className="space-y-3" data-testid="colour-settings">
    <div className="grid grid-cols-3 gap-1.5" role="radiogroup" data-testid="palette-options">
      {PALETTE_OPTIONS.map(([v, label]) => (
        <button key={v} role="radio" aria-checked={s.palette === v} onClick={() => set("palette", v)} data-testid={`palette-option-${v}`}
          className={`flex flex-col items-center gap-1 rounded-md border px-1 py-1.5 text-[11px] transition-colors ${s.palette === v ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
          <span className="whitespace-nowrap">{label}</span>
          <span className="flex gap-0.5" aria-hidden="true" data-testid={`palette-swatches-${v}`}>
            {["red", "blue", "yellow"].map((c) => (
              <span key={c} className="h-2 w-2 rounded-[2px] ring-1 ring-inset ring-black/10" style={{ backgroundColor: PALETTES[v][c] }} data-testid={`palette-swatch-${v}-${c}`} />
            ))}
          </span>
        </button>
      ))}
    </div>
    <SliderRow id="color-intensity" label="Colour intensity" value={s.color_intensity} min={25} max={100} step={1} unit="%" onChange={(v) => set("color_intensity", v)} />
    <SliderRow id="color-contrast" label="Colour contrast" value={s.color_contrast} min={80} max={130} step={1} unit="%" onChange={(v) => set("color_contrast", v)} />
    <Button variant="outline" size="sm" className="h-7 w-full text-[11px]" data-testid="reset-colours-button"
      onClick={() => { set("palette", "original"); set("color_intensity", 100); set("color_contrast", 100); }}>
      Reset to original colours
    </Button>
  </div>
);

const LAYOUT_OPTIONS = [
  ["continuous", "Continuous"],
  ["wrapped", "Wrapped"],
];

const LayoutControls = ({ s, set, editMode }) => (
  <div className="space-y-3" data-testid="alignment-layout-controls">
    <div className="grid grid-cols-2 gap-1.5" role="radiogroup" data-testid="alignment-layout-options">
      {LAYOUT_OPTIONS.map(([v, label]) => (
        <button key={v} role="radio" aria-checked={s.layout === v} onClick={() => set("layout", v)} data-testid={`alignment-layout-option-${v}`}
          className={`rounded-md border px-2 py-1.5 text-[11px] transition-colors ${s.layout === v ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
          {label}
        </button>
      ))}
    </div>
    {s.layout === "wrapped" && (
      <NumberRow id="block-columns" label="Columns per block" value={s.block_columns} step={1} min={BLOCK_COLUMNS_MIN}
        onChange={(v) => set("block_columns", clampBlockColumns(v))} />
    )}
    {s.layout === "wrapped" && (
      <p className="text-[11px] leading-relaxed text-slate-500" data-testid="alignment-layout-note">
        {editMode ? "Edit Alignment mode uses the Continuous layout; Wrapped returns in View mode." : `Alignment columns per block, including gaps (${BLOCK_COLUMNS_MIN}–${BLOCK_COLUMNS_MAX}). Also applies to PNG, SVG and PDF exports.`}
      </p>
    )}
  </div>
);

const COLOR_GROUP_OPTIONS = [
  ["negative", "Negatively ionizable (D, E)"],
  ["positive", "Positively ionizable (K, R, H)"],
  ["sulfur", "Sulfur-containing (C, M)"],
  ["polar", "Polar uncharged (N, Q, S, T, Y, W)"],
];

const ColourVisibility = ({ hidden, onChange }) => (
  <div className="space-y-3" data-testid="property-colour-visibility">
    {COLOR_GROUP_OPTIONS.map(([key, label]) => (
      <div key={key} className="flex items-center gap-2">
        <Checkbox id={`colour-${key}`} data-testid={`colour-visibility-${key}-checkbox`} checked={!hidden.includes(key)}
          onCheckedChange={(on) => onChange(on ? hidden.filter((g) => g !== key) : [...hidden, key])} />
        <Label htmlFor={`colour-${key}`} className="text-xs text-slate-700">{label}</Label>
      </div>
    ))}
    <div className="grid grid-cols-2 gap-1.5">
      <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => onChange([])} data-testid="show-all-colours-button">Show all colours</Button>
      <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => onChange(COLOR_GROUP_OPTIONS.map(([k]) => k))} data-testid="hide-all-colours-button">Hide all colours</Button>
    </div>
  </div>
);

const Section = ({ title, children }) => (
  <section className="space-y-4">
    <h3 className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-slate-500">{title}</h3>
    {children}
  </section>
);

const SliderRow = ({ id, label, value, min, max, step, unit = "", onChange }) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between">
      <Label htmlFor={id} className="text-xs text-slate-700">{label}</Label>
      <span className="font-mono text-[11px] text-slate-500" data-testid={`${id}-value`}>{Number(value).toFixed(step < 1 ? 2 : 0)}{unit}</span>
    </div>
    <Slider id={id} data-testid={`${id}-slider`} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} />
  </div>
);

const SwitchRow = ({ id, label, checked, onChange }) => (
  <div className="flex items-center justify-between">
    <Label htmlFor={id} className="text-xs text-slate-700">{label}</Label>
    <Switch id={id} data-testid={`${id}-switch`} checked={checked} onCheckedChange={onChange} />
  </div>
);

const NumberRow = ({ id, label, value, placeholder, onChange, step = 0.1, min = 0 }) => {
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => setDraft(value ?? ""), [value]);
  const commit = () => {
    onChange(draft === "" ? null : Number(draft));
    setDraft(value ?? "");
  };
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id} className="text-xs text-slate-700">{label}</Label>
      <Input id={id} data-testid={`${id}-input`} type="number" step={step} min={min} placeholder={placeholder} className="h-8 w-24 font-mono text-xs"
        value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
    </div>
  );
};

export const SettingsPanel = () => {
  const { settings: s, updateSetting: set, resetSettings, editMode } = useApp();
  return (
    <div className="space-y-7" data-testid="settings-panel">
      <Section title="Alignment layout">
        <LayoutControls s={s} set={set} editMode={editMode} />
      </Section>
      <Section title="Symbols">
        <SliderRow id="symbol-scale" label="Symbol size" value={s.symbol_scale} min={0.3} max={2.5} step={0.05} unit="×" onChange={(v) => set("symbol_scale", v)} />
        <SliderRow id="h-spacing" label="Horizontal spacing" value={s.h_spacing} min={0.5} max={3} step={0.05} unit="×" onChange={(v) => set("h_spacing", v)} />
        <SliderRow id="v-spacing" label="Vertical spacing" value={s.v_spacing} min={0.5} max={3} step={0.05} unit="×" onChange={(v) => set("v_spacing", v)} />
        <div className="space-y-2">
          <Label className="text-xs text-slate-700">Sequence connector line</Label>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup" data-testid="connector-line-options">
            {CONNECTOR_OPTIONS.map(([v, label, swatch]) => (
              <button key={v} role="radio" aria-checked={s.connector_line === v} onClick={() => set("connector_line", v)} data-testid={`connector-line-option-${v}`}
                className={`flex items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] transition-colors ${s.connector_line === v ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}>
                <span className="h-px w-3" style={{ background: swatch, outline: swatch === "transparent" ? "1px dashed #cbd5e1" : "none" }} />
                {label}
              </button>
            ))}
          </div>
        </div>
      </Section>
      <Section title="Colour Settings">
        <ColourSettings s={s} set={set} />
      </Section>
      <Section title="Property Colour Visibility">
        <ColourVisibility hidden={s.hidden_colors} onChange={(v) => set("hidden_colors", v)} />
      </Section>
      <Section title="Property Barcode">
        <SwitchRow id="show-property-track" label="Show Property Barcode" checked={!!s.show_property_track} onChange={(v) => set("show_property_track", v)} />
      </Section>
      <Section title="Typography">
        <div className="space-y-2">
          <Label className="text-xs text-slate-700">Font family</Label>
          <Select value={s.font_family} onValueChange={(v) => set("font_family", v)}>
            <SelectTrigger className="h-8 text-xs" data-testid="font-family-select"><SelectValue /></SelectTrigger>
            <SelectContent>
              {FONT_OPTIONS.map((f) => <SelectItem key={f} value={f} data-testid={`font-option-${f.replace(/\s+/g, "-").toLowerCase()}`}>{f}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <SliderRow id="font-size" label="Residue letter size" value={s.font_size} min={3} max={24} step={0.5} unit=" pt" onChange={(v) => set("font_size", v)} />
        <SliderRow id="label-size" label="Sequence label size" value={s.label_size} min={3} max={30} step={0.5} unit=" pt" onChange={(v) => set("label_size", v)} />
      </Section>
      <Section title="Labels & numbering">
        <SwitchRow id="show-labels" label="Sequence identifiers" checked={s.show_labels} onChange={(v) => set("show_labels", v)} />
        <SwitchRow id="show-numbering" label="Position numbering" checked={s.show_numbering} onChange={(v) => set("show_numbering", v)} />
        <NumberRow id="numbering-interval" label="Numbering interval" value={s.numbering_interval} step={1}
          onChange={(v) => set("numbering_interval", Math.max(1, Math.round(v || 1)))} />
        <NumberRow id="numbering-start" label="Numbering starts at" value={s.numbering_start} step={1} min={-1000000}
          onChange={(v) => set("numbering_start", v === null || !Number.isFinite(v) ? 1 : Math.max(-1000000, Math.min(1000000, Math.round(v))))} />
      </Section>
      <Section title="Figure">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="background" className="text-xs text-slate-700">Background colour</Label>
          <div className="flex items-center gap-2">
            <input id="background" type="color" data-testid="background-color-input" value={s.background} onChange={(e) => set("background", e.target.value.toUpperCase())}
              className="h-8 w-10 cursor-pointer rounded border border-slate-200 bg-white p-0.5" />
            <span className="font-mono text-[11px] text-slate-500">{s.background}</span>
          </div>
        </div>
        <SwitchRow id="transparent" label="Transparent export background" checked={s.transparent} onChange={(v) => set("transparent", v)} />
        <NumberRow id="cell-inches" label="Cell size (in)" value={s.cell_inches} step={0.05} onChange={(v) => set("cell_inches", Math.min(1.5, Math.max(0.05, v || 0.5)))} />
        <NumberRow id="fig-width" label="Figure width (in)" value={s.fig_width} placeholder="auto" onChange={(v) => set("fig_width", v || null)} />
        <NumberRow id="fig-height" label="Figure height (in)" value={s.fig_height} placeholder="auto" onChange={(v) => set("fig_height", v || null)} />
        <p className="text-[11px] leading-relaxed text-slate-500">Setting a width or height overrides the cell size. Proportions are always preserved.</p>
      </Section>
      <Button variant="outline" size="sm" className="w-full" onClick={resetSettings} data-testid="reset-settings-button">
        <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset to scientific defaults
      </Button>
    </div>
  );
};
