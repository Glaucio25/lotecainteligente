import { expect, it } from "vitest";
import { fmtTime } from "./format";
it("shows UTC timestamps in Brasília time on server and browser", () => {
  expect(fmtTime("2026-11-28T19:03:00Z")).toContain("16:03");
});