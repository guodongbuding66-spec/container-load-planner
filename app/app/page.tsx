import { WorkbenchLocaleGate } from "../../components/workbench-locale-gate";
import { PackingApp } from "../../components/packing-app";
import { TransportAppearanceProvider } from "../../components/transport-appearance";

export default function AppWorkbenchPage() {
  return (
    <>
      <WorkbenchLocaleGate />
      <TransportAppearanceProvider>
        <PackingApp />
      </TransportAppearanceProvider>
    </>
  );
}
