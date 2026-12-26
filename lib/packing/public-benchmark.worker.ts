import { buildPublicBenchmarkSuite, runPublicBenchmarkSuite, type BenchmarkRunRow } from "./public-benchmarks";

type BenchmarkJob = number | { suite: "fixed"; strategy: BenchmarkRunRow["strategy"] };

self.onmessage = (event: MessageEvent<BenchmarkJob>) => {
  try {
    const input = event.data;
    if (typeof input === "number") {
      if (!Number.isInteger(input) || input < 50 || input > 1000) throw new RangeError();
      const cases = buildPublicBenchmarkSuite(input, 20261130).filter(test => test.suite === "random");
      self.postMessage(runPublicBenchmarkSuite(cases, "practical"));
      return;
    }

    const cases = buildPublicBenchmarkSuite(0);
    for (const test of cases) {
      const { rows } = runPublicBenchmarkSuite([test], input.strategy);
      self.postMessage({ row: rows[0], total: cases.length });
    }
  } catch {
    self.postMessage(null);
  }
};
