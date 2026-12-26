"use client";

import { useId, useRef, useState } from "react";
import type { LoadingWorkflow } from "../lib/packing/types";
import { ChevronDown } from "lucide-react";
import { EXPERT_STEPS, SIMPLE_STEPS, navigationMode, stepAvailability, type WorkflowStep } from "../lib/packing/workflow-navigation";
import {mixLabel} from "../lib/packing/mix-label";
import { tr, tt, useLanguage, getAppLanguage } from "./language";

export type { WorkflowStep } from "../lib/packing/workflow-navigation";

export const workflowStepLabel = (id: WorkflowStep, workflow: LoadingWorkflow) =>
    id === 2 && (workflow === "direct" || workflow === "single-capacity")
      ? tr("底托选项", "Floor options")
      : id === 4 && (workflow === "direct" || workflow === "single-capacity")
        ? tr("散箱布置", "Loose layout")
        : id === 1 && workflow === "pallet-only"
          ? tr("装载方式", "Workflow")
          : ({
              1: tr("选柜型", "Container"), 2: tr("选包装", "Packaging"),
              3: tr("录入货物", "Cargo"), 4: tr("布置预览", "Layout"),
              5: tr("装载规则", "Rules"), 6: tr("核对计算", "Review"),
              7: tr("查看方案", "Results"), 8: mixLabel[getAppLanguage()],
            } satisfies Record<WorkflowStep, string>)[id];

export function WorkflowSteps({
  current,
  maxUnlocked,
  onSelect,
  workflow = "palletized",
  simpleMode = false,
  onToggleSimpleMode,
}: {
  workflow?: LoadingWorkflow;
  current: WorkflowStep;
  maxUnlocked?: WorkflowStep;
  onSelect: (step: WorkflowStep) => void;
  simpleMode?: boolean;
  onToggleSimpleMode?: () => void;
}) {
  const unlockedStep = Math.max(current, maxUnlocked ?? current);
  useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);

  const drawerId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const effectiveSimple = navigationMode(simpleMode, current);
  const canMix = workflow === "direct" || workflow === "palletized";
  const visibleSteps = effectiveSimple ? SIMPLE_STEPS : canMix ? EXPERT_STEPS : EXPERT_STEPS.slice(0,7);
  const fullLabel = (value:string) => canMix ? value.replace("7","8").replace("٧","٨") : value;
  const totalCount = visibleSteps.length;
  const activeIdx = Math.max(0, visibleSteps.findIndex(id => id === current));
  const activeStep = visibleSteps[activeIdx] ?? visibleSteps[0];

  const labelFor = (id: WorkflowStep) => workflowStepLabel(id,workflow);

  const modeToggle = () => onToggleSimpleMode && (
    <button type="button" className={`mode-switch-pill${effectiveSimple ? " is-simple" : ""}`}
      aria-pressed={effectiveSimple} onClick={() => {setMobileOpen(false);onToggleSimpleMode();}}
      aria-label={effectiveSimple ? fullLabel(tr("切换回完整 7 步专家模式", "Switch to full 7-step Expert Mode")) : tr("切换至极简 3 步新手模式", "Switch to 3-step Simple Mode")}
      title={effectiveSimple ? fullLabel(tr("切换回完整 7 步专家模式", "Switch to full 7-step Expert Mode")) : tr("切换至极简 3 步新手模式", "Switch to 3-step Simple Mode")}>
      {effectiveSimple ? fullLabel(tr("7 步专家模式", "Expert Mode")) : tr("极简 3 步新手模式", "3-step Simple Mode")}
    </button>
  );

  return (
    <div className="wizard-steps-shell" id="workflow-navigation">
      <div className="mobile-step-capsule" onKeyDown={event => {
        if (mobileOpen && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setMobileOpen(false);
          triggerRef.current?.focus({ preventScroll: true });
        }
      }}>
        <button
          type="button"
          className="mobile-step-trigger"
          ref={triggerRef}
          aria-controls={drawerId}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
        >
          <span>
            {tt`步骤 ${activeIdx + 1} / ${totalCount}`} ·{" "}
            <strong>{labelFor(activeStep)}</strong>
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        {modeToggle()}
          <nav id={drawerId} className="mobile-step-drawer" aria-label={tr("装柜计算步骤", "Loading workflow")} hidden={!mobileOpen}>
            {visibleSteps.map((id, idx) => (
              <button
                type="button"
                key={id}
                aria-current={current === id ? "step" : undefined}
                className={stepAvailability(id,current,unlockedStep)}
                disabled={id > unlockedStep}
                onClick={() => {
                  onSelect(id);
                  setMobileOpen(false);
                  triggerRef.current?.focus({preventScroll:true});
                }}
              >
                <span className="wizard-step-number" aria-hidden="true">
                  {idx + 1}
                </span>
                <span>{labelFor(id)}</span>
              </button>
            ))}
          </nav>
      </div>

      <div className="wizard-steps-row">
        <nav className={`wizard-steps${effectiveSimple ? " wizard-steps-simple" : canMix ? " wizard-steps-mix" : ""}`} aria-label={tr("装柜计算步骤", "Loading workflow")}>
          {visibleSteps.map((id, idx) => (
            <button
              type="button"
              key={id}
              aria-current={current === id ? "step" : undefined}
              className={stepAvailability(id,current,unlockedStep)}
              disabled={id > unlockedStep}
              onClick={() => onSelect(id)}
            >
              <span className="wizard-step-number" aria-hidden="true">
                {idx + 1}
              </span>
              <strong>{labelFor(id)}</strong>
            </button>
          ))}
        </nav>
        {modeToggle()}
      </div>
    </div>
  );
}
