import { afterEach, expect, it, vi } from "vitest";
import { recipeDeadline } from "./recipe-deadline";

afterEach(() => { vi.useRealTimers(); });

it("a slow cold start does not consume the computation budget", () => {
  vi.useFakeTimers();
  const expired = vi.fn(), deadline = recipeDeadline(expired);
  vi.advanceTimersByTime(32_000);
  deadline.started();
  vi.advanceTimersByTime(11_999);
  deadline.started();
  expect(expired).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(expired).toHaveBeenCalledWith("compute");
  vi.advanceTimersByTime(60_000);
  expect(expired).toHaveBeenCalledTimes(1);
});

it("bounds a failed download and ignores late worker startup", () => {
  vi.useFakeTimers();
  const expired = vi.fn(), deadline = recipeDeadline(expired);
  vi.advanceTimersByTime(45_000);
  expect(expired).toHaveBeenCalledWith("startup");
  deadline.started();
  vi.advanceTimersByTime(12_000);
  expect(expired).toHaveBeenCalledTimes(1);
});

it("cancels both phases on result or SKU change", () => {
  vi.useFakeTimers();
  const expired = vi.fn();
  for (const running of [false,true]) {
    const deadline = recipeDeadline(expired);
    if (running) deadline.started();
    deadline.cancel();
    deadline.started();
    vi.advanceTimersByTime(60_000);
  }
  expect(expired).not.toHaveBeenCalled();
});
