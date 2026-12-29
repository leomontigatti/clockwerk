import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { connect, noNumber, pair } from "#/dev/fake-grimstroke.ts";
import type { FakeStatus } from "#/dev/fake-grimstroke.ts";
import {
  adminCaller,
  setUpPairedOrganization,
  staffCaller,
} from "#/organization/organization.test-support.ts";

afterEach(() => {
  vi.useRealTimers();
});

type Setup = Awaited<ReturnType<typeof setUpPairedOrganization>>;

async function read({ organization }: Setup, caller = adminCaller) {
  const answer = await organization.whatsappNumber(caller);
  if (!answer.ok) {
    throw new Error(answer.reason);
  }
  return answer;
}

/** A paired computer that has said `status`, and whether the risk was accepted before. */
async function setUp({
  accepted = true,
  status = noNumber,
}: { accepted?: boolean; status?: FakeStatus } = {}) {
  const at = await setUpPairedOrganization();
  if (accepted) {
    await at.organization.acceptBanRisk(adminCaller);
  }
  const computer = await at.connect(status);
  await vi.waitFor(async () => {
    expect((await read(at)).number?.state).toBe(status.whatsapp ?? "connected");
  });
  return { at, computer };
}

const linking = (code: string) => ({
  ...noNumber,
  whatsapp: "linking",
  qr: { code, expires_at: Date.now() + 20_000 },
});

const qrIs = (at: Setup, code: string | null) =>
  vi.waitFor(async () => expect((await read(at)).number?.qr).toBe(code));

/** Waits until all sent before has been heard, then gives what was asked of the link. */
async function linkAsked(computer: Awaited<ReturnType<typeof setUp>>["computer"]) {
  await computer.ping();
  return computer.linkAsked;
}

describe("accepting that the number can be banned", () => {
  it("records who accepted and when, and a later acceptance changes neither", async () => {
    const at = await setUpPairedOrganization();
    expect((await read(at)).riskAccepted).toBeNull();

    vi.useFakeTimers({ toFake: ["Date"], now: 1_800_000_000_000 });
    expect(await at.organization.acceptBanRisk(adminCaller)).toEqual({ ok: true });
    await at.organization.addMember(adminCaller, {
      userId: "user-other",
      name: "Olga Otra",
      email: "olga@example.com",
      role: "admin",
    });
    vi.setSystemTime(1_800_000_060_000);
    expect(await at.organization.acceptBanRisk({ userId: "user-other" })).toEqual({ ok: true });

    expect((await read(at, staffCaller)).riskAccepted).toEqual({
      by: "Ana Admin",
      at: 1_800_000_000_000,
    });
  });

  it("is only an admin's: staff's attempt records nothing", async () => {
    const at = await setUpPairedOrganization();
    expect(await at.organization.acceptBanRisk(staffCaller)).toEqual({
      ok: false,
      reason: "forbidden",
    });
    expect((await read(at)).riskAccepted).toBeNull();
  });
});

describe("linking the number", () => {
  it("asks grimstroke for a link that receives, once the risk is accepted and not before", async () => {
    const { at, computer } = await setUp({ accepted: false });
    expect(await at.organization.linkWhatsapp(adminCaller)).toEqual({
      ok: false,
      reason: "riskNotAccepted",
    });
    expect(await linkAsked(computer)).toEqual([]);

    await at.organization.acceptBanRisk(adminCaller);
    expect(await at.organization.linkWhatsapp(adminCaller)).toEqual({ ok: true });
    expect(await linkAsked(computer)).toEqual([{ type: "link", receive: true }]);
  });

  it.each(["linking", "connecting", "connected", "unlinking", "stopped"])(
    "asks for nothing while %s",
    async (whatsapp) => {
      const { at, computer } = await setUp({ status: { whatsapp } });
      expect(await at.organization.linkWhatsapp(adminCaller)).toEqual({
        ok: false,
        reason: "notUnlinked",
      });
      expect(await linkAsked(computer)).toEqual([]);
    },
  );

  it("is refused while the computer is not connected", async () => {
    const at = await setUpPairedOrganization();
    await at.organization.acceptBanRisk(adminCaller);
    const refused = { ok: false, reason: "notConnected" };
    expect(await at.organization.linkWhatsapp(adminCaller)).toEqual(refused);
    expect(await at.organization.unlinkWhatsapp(adminCaller)).toEqual(refused);
  });

  it("shows each new QR in place of the last, and none once it is linked", async () => {
    const { at, computer } = await setUp();
    computer.status(linking("2@first"));
    await qrIs(at, "2@first");
    computer.status(linking("2@second"));
    await qrIs(at, "2@second");

    computer.status({});
    await qrIs(at, null);
    expect((await read(at)).number).toMatchObject({ state: "connected", phone: "5491100000000" });
  });

  it("shows a QR whose expiry has passed by our clock: the computer's may be wrong", async () => {
    const { at, computer } = await setUp();
    computer.status({ ...linking("2@late-clock"), qr: { code: "2@late-clock", expires_at: 1 } });
    await qrIs(at, "2@late-clock");
  });

  it("shows the QR to no staff, and to nobody before the risk is accepted", async () => {
    const { at } = await setUp({ accepted: false, status: linking("2@secret") });
    expect(JSON.stringify(await read(at))).not.toContain("2@secret");

    await at.organization.acceptBanRisk(adminCaller);
    await qrIs(at, "2@secret");
    expect(JSON.stringify(await read(at, staffCaller))).not.toContain("2@secret");
    expect(JSON.stringify(await at.organization.grimstroke(adminCaller))).not.toContain("2@secret");
  });

  it("forgets the QR with the connection that brought it", async () => {
    const { at, computer } = await setUp({ status: linking("2@gone") });
    await qrIs(at, "2@gone");
    computer.socket.close();
    await vi.waitFor(async () => expect((await read(at)).number).toBeNull());

    const back = await connect(at.network, at.pairing, undefined, noNumber);
    expect(back.ok).toBe(true);
    await qrIs(at, null);
  });

  it("says why a link ended", async () => {
    const { at, computer } = await setUp({ status: linking("2@made-up") });
    computer.status({ ...noNumber, reason: "qr_expired" });
    await vi.waitFor(async () => {
      expect((await read(at)).number).toMatchObject({ state: "unlinked", reason: "qr_expired" });
    });
  });
});

describe("unlinking the number", () => {
  it.each(["connected", "connecting"])("asks grimstroke to, while %s", async (whatsapp) => {
    const { at, computer } = await setUp({ status: { whatsapp } });
    expect(await at.organization.unlinkWhatsapp(adminCaller)).toEqual({ ok: true });
    expect(await linkAsked(computer)).toEqual([{ type: "unlink" }]);
  });

  it.each(["unlinked", "linking", "unlinking", "stopped"])(
    "asks for nothing while %s",
    async (whatsapp) => {
      const { at, computer } = await setUp({ status: { ...noNumber, whatsapp } });
      expect(await at.organization.unlinkWhatsapp(adminCaller)).toEqual({
        ok: false,
        reason: "notLinked",
      });
      expect(await linkAsked(computer)).toEqual([]);
    },
  );

  it("keeps the number that was unlinked, to say which one it was", async () => {
    const { at, computer } = await setUp({ status: {} });
    computer.status(noNumber);
    await vi.waitFor(async () => {
      expect((await read(at)).number).toMatchObject({
        state: "unlinked",
        reason: null,
        phone: "5491100000000",
      });
    });
  });

  it("says nothing of the number until a computer paired in its place has", async () => {
    const { at } = await setUp({ status: {} });
    const created = await at.organization.createPairingCode(adminCaller);
    const another = created.ok && (await pair(at.network, at.pairing.url, created.code));
    expect(another).toBeTruthy();
    await vi.waitFor(async () => expect((await read(at)).number).toBeNull());
  });
});

it("lets no staff link or unlink", async () => {
  const { at, computer } = await setUp();
  const refused = { ok: false, reason: "forbidden" };
  expect(await at.organization.linkWhatsapp(staffCaller)).toEqual(refused);
  computer.status({});
  await vi.waitFor(async () => expect((await read(at)).number?.state).toBe("connected"));
  expect(await at.organization.unlinkWhatsapp(staffCaller)).toEqual(refused);
  expect(await linkAsked(computer)).toEqual([]);
});
