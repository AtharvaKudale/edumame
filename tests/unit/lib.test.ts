import { describe, expect, it } from "vitest";

import { attendancePercentage } from "@/features/attendance/totals";
import { formatOptions, parseOptions } from "@/lib/option-lines";
import { comparePlaces, examState, formatScore } from "@/features/exams/values";
import { readReportFilters } from "@/features/reports/filters";
import { formatDay, isoToZoned, sumAmounts, zonedToIso } from "@/lib/format";
import { isIsoDate, isUuid, likePattern, pageHref, readListParams } from "@/lib/list-params";

describe("times and amounts", () => {
  it("converts institute time to an instant and back", () => {
    expect(zonedToIso("2026-12-28T10:30", "Asia/Kolkata")).toBe("2026-12-28T05:00:00.000Z");
    expect(isoToZoned("2026-12-28T05:00:00Z", "Asia/Kolkata")).toBe("2026-12-28T10:30");
    expect(zonedToIso("2026-07-01T12:00", "Europe/London")).toBe("2026-07-01T11:00:00.000Z");
  });

  it("shows the day at the institute, also just after midnight", () => {
    expect(formatDay("2026-12-28T20:00:00Z", "Asia/Kolkata")).toBe("29 Dec 2026");
    expect(formatDay(null, "Asia/Kolkata")).toBe("–");
  });

  it("adds decimals exactly", () => expect(sumAmounts([0.1, 0.2, 0.3])).toBe(0.6));
});

describe("list parameters", () => {
  it("falls back on bad input", () => {
    expect(readListParams({ page: "-3", q: ["a", "b"] }).page).toBe(1);
    expect(readListParams({ page: "99999999999999999999" }).page).toBe(1);
    expect(readListParams({ batch: ["x"] }).get("batch")).toBeUndefined();
  });

  it("removes filter syntax from a search", () => {
    expect(likePattern("a%,b)(c*")).not.toMatch(/[,()*]/);
    expect(isUuid("1 or 1=1")).toBe(false);
    expect(isIsoDate("2026-13-45")).toBe(false);
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("2028-02-29")).toBe(true);
  });

  it("keeps the filters while paging", () => {
    expect(pageHref("/students", { q: "a b", page: "4" })(2)).toBe("/students?q=a+b&page=2");
  });
});

describe("attendance", () => {
  it("counts late as attended and leaves excused out", () => {
    expect(attendancePercentage([{ classes: 10, present: 6, late: 1, excused: 2 }])).toBe(87.5);
    expect(attendancePercentage([{ classes: 1, present: 0, late: 0, excused: 1 }])).toBeNull();
  });
});

describe("exams", () => {
  it("reads options, one on each line", () => {
    const text = "3\n* 4\n\n5";
    const options = parseOptions(text);
    expect(options.map(({ is_correct }) => is_correct)).toEqual([false, true, false]);
    expect(
      formatOptions(options.map(({ body, is_correct }) => ({ body, isCorrect: is_correct }))),
    ).toBe("3\n* 4\n5");
  });

  it("numbers questions by section, then by position", () => {
    const place = (id: string, position: number, section?: number) => ({
      id,
      position,
      exam_sections: section === undefined ? null : { position: section },
    });
    const places = [place("d", 1), place("c", 1, 2), place("b", 9, 1), place("a", 9, 1)];
    expect(places.sort(comparePlaces).map(({ id }) => id)).toEqual(["a", "b", "c", "d"]);
  });

  it("derives the state from the clock", () => {
    const exam = {
      status: "published",
      opens_at: "2026-01-01T10:00:00Z",
      closes_at: "2026-01-01T11:00:00Z",
      results_published_at: null,
    };
    expect(examState(exam, Date.parse("2026-01-01T09:59:59Z"))).toBe("scheduled");
    expect(examState(exam, Date.parse("2026-01-01T10:00:00Z"))).toBe("open");
    expect(examState(exam, Date.parse("2026-01-01T11:00:00Z"))).toBe("closed");
    expect(formatScore(4.5, 5)).toBe("4.5 of 5 (90%)");
  });
});

describe("report filters", () => {
  it("uses the last 90 days and refuses a reversed period", () => {
    const get = (values: Record<string, string>) => (name: string) => values[name];
    expect(readReportFilters(get({}), "2026-12-28").from).toBe("2026-09-29");
    expect(readReportFilters(get({ from: "2027-01-01" }), "2026-12-28").from).toBe("2026-09-29");
  });
});
