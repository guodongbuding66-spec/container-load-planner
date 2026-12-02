import { buildPublicBenchmarkSuite, runPublicBenchmarkSuite } from "./public-benchmarks";

self.onmessage = (event: MessageEvent<number>) => {
  try {
    const cases = buildPublicBenchmarkSuite(event.data, 20261130);
    self.postMessage(runPublicBenchmarkSuite(cases, "practical"));
  } catch {
    self.postMessage(null);
  }
};
