import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMasterAlert = vi.fn().mockResolvedValue("sent");
vi.mock("@/lib/master-alert", () => ({ sendMasterAlert: (text: string) => sendMasterAlert(text) }));

type Row = { key: string; status: string; lastAlertAt: Date | null; count: number; severity: string; firstSeenAt: Date; lastUsername: string | null };
const rows = new Map<string, Row>();
let dbDown = false;
let raceOnCreate = false;

vi.mock("@/lib/prisma", () => ({
  prisma: {
    healthProblem: {
      findUnique: async ({ where }: { where: { key: string } }) => {
        if (dbDown) throw new Error("connection refused");
        return rows.get(where.key) ?? null;
      },
      create: async ({ data }: { data: Row & { severity: string } }) => {
        const row = { ...data, count: 1, firstSeenAt: new Date(), status: "open" };
        rows.set(data.key, row);
        // Another request created the same row first: the database refuses the second one.
        if (raceOnCreate) throw Object.assign(new Error("Unique constraint failed"), { code: "P2002" });
        return row;
      },
      update: async ({ where, data }: { where: { key: string }; data: Record<string, unknown> }) => {
        const row = rows.get(where.key)!;
        row.count += 1;
        row.status = "open";
        if (data.lastAlertAt) row.lastAlertAt = data.lastAlertAt as Date;
        return row;
      },
    },
  },
}));

const { reportProblem } = await import("@/lib/health-report");

const input = { kind: "reservation_failed" as const, place: "/api/reservations", message: "boom for a@b.co", errorName: "Error" };

describe("reportProblem", () => {
  beforeEach(() => {
    rows.clear();
    dbDown = false;
    raceOnCreate = false;
    sendMasterAlert.mockClear();
  });

  it("alerts once for a burst and counts the repeats", async () => {
    for (let i = 0; i < 20; i++) await reportProblem(input);
    expect(sendMasterAlert).toHaveBeenCalledTimes(1);
    expect(rows.values().next().value?.count).toBe(20);
    const text = sendMasterAlert.mock.calls[0][0] as string;
    expect(text.startsWith("URGENT: ")).toBe(true);
    expect(text).not.toContain("a@b.co");
  });

  it("still alerts when the database is down, throttled in memory, and says it was not recorded", async () => {
    dbDown = true;
    const down = { ...input, place: "/api/db-down-case" };
    await reportProblem(down);
    await reportProblem(down);
    expect(sendMasterAlert).toHaveBeenCalledTimes(1);
    expect(sendMasterAlert.mock.calls[0][0]).toContain("Not recorded in the Health view");
  });

  it("counts a simultaneous first occurrence on the existing row instead of claiming the database is down", async () => {
    raceOnCreate = true;
    await reportProblem({ ...input, place: "/api/race" });
    expect(rows.get("reservation_failed|/api/race|Error")?.count).toBe(2);
    expect(sendMasterAlert).toHaveBeenCalledTimes(1);
    expect(sendMasterAlert.mock.calls[0][0]).not.toContain("Not recorded");
  });

  it("never throws, even when sending the alert fails", async () => {
    sendMasterAlert.mockRejectedValueOnce(new Error("telegram down"));
    await expect(reportProblem({ ...input, place: "/api/other" })).resolves.toBeUndefined();
  });
});
