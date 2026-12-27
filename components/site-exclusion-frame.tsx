"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import { ULD_PREFIX, uldProfile } from "../lib/packing/uld-profile";
import type { ContainerSpec } from "../lib/packing/types";
import { tr, useLanguage } from "./language";

export type SiteExclusionProps = {
  container: ContainerSpec;
  clearance: number;
  only?: boolean;
  invalid?: boolean;
  resetToken?: number;
  accessoryEditor?: ReactNode;
  activeAccessoryId?: string | null;
  onSelectAccessory?: (id: string | null) => void;
  onChange: (v: ContainerSpec) => void;
  onValidityChange: (key: string, valid: boolean) => void;
};

export type RegionEditorProps = SiteExclusionProps & { previewRequested: boolean };

// The native disclosure keeps focus while its editor downloads. Once shown,
// retain the editor, its input drafts and the GPU camera across toggles.
export function SiteExclusionFrame({ Editor, eager, ...props }: SiteExclusionProps & {
  Editor: ComponentType<RegionEditorProps>;
  eager?: boolean;
}) {
  useLanguage();
  const [requested, setRequested] = useState(false);
  const regions = props.container.exclusions ?? [];
  const accessories = regions.filter(region => region.accessory).length;
  const hasUserRegions = !uldProfile(props.container) ? regions.length > 0 :
    regions.some(region => !region.id.startsWith(ULD_PREFIX));
  const autoOpen = hasUserRegions || !!props.invalid;
  // Loaded workspaces and built-in ULD bounds must always run validation,
  // even when the corresponding panel is closed.
  return <details className="stage-options space-advanced site-exclusion-panel" open={autoOpen}
    data-testid="site-exclusion-panel" onToggle={event => {
      if (event.target === event.currentTarget && event.currentTarget.open) setRequested(true);
    }}>
    <summary>
      {tr("柜内障碍与禁占区", "Obstacles and keep-clear regions")} {regions.length - accessories} · {tr("附件", "Accessories")} {accessories}
    </summary>
    {(eager || requested || autoOpen || regions.length > 0) &&
      <Editor {...props} previewRequested={requested || autoOpen}/>}
  </details>;
}
