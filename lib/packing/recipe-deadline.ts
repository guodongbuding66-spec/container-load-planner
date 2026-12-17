// The first module worker can spend longer downloading its dependencies than
// actually packing. Start the computation budget only on its acknowledgement.
export function recipeDeadline(expired: (phase: "startup" | "compute") => void) {
  let phase: "startup" | "compute" | "done" = "startup";
  function expire() {
    if (phase === "done") return;
    const previous = phase;
    phase = "done";
    expired(previous);
  }
  let timer = setTimeout(expire, 45_000);
  return {
    started() {
      if (phase !== "startup") return;
      clearTimeout(timer);
      phase = "compute";
      timer = setTimeout(expire, 12_000);
    },
    cancel() {
      phase = "done";
      clearTimeout(timer);
    },
  };
}
