import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { connect, pair } from "#/dev/fake-grimstroke.ts";
import {
  adminCaller,
  networkTo,
  setUpTestOrganization,
  staffCaller,
} from "#/organization/organization.test-support.ts";

const minute = 60_000;

afterEach(() => {
  vi.useRealTimers();
});

/** Moves the clock the object reads, and no timer. */
function passTime(ms: number) {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + ms });
}

/** A fresh organization, and grimstroke's side of the network to it. */
async function setUp() {
  const organization = await setUpTestOrganization();
  return { organization, ...networkTo(organization) };
}

type Organization = Awaited<ReturnType<typeof setUp>>["organization"];

async function newCode(organization: Organization) {
  const created = await organization.createPairingCode(adminCaller);
  if (!created.ok) {
    throw new Error(`no code: ${created.reason}`);
  }
  return created.code;
}

async function paired(at: Awaited<ReturnType<typeof setUp>>) {
  const pairing = await pair(at.network, at.address, await newCode(at.organization));
  if (!pairing) {
    throw new Error("the pairing was refused");
  }
  return pairing;
}

async function connection(organization: Organization, caller = adminCaller) {
  const read = await organization.grimstroke(caller);
  return read.ok ? read.connection : read.reason;
}

describe("the pairing code", () => {
  it("works once: the second computer to use it is refused, and the first keeps its token", async () => {
    const at = await setUp();
    const code = await newCode(at.organization);

    const first = await pair(at.network, at.address, code);
    expect(first).toEqual({ url: at.address, token: expect.stringMatching(/^[\w-]{43}$/) });
    expect(await pair(at.network, at.address, code)).toBeNull();

    expect(await connect(at.network, first!)).toMatchObject({ ok: true });
  });

  it("is read whatever its case, spaces and dashes", async () => {
    const at = await setUp();
    const code = await newCode(at.organization);
    const typed = `${" - ".repeat(30)}${code.slice(0, 4).toLowerCase()} - ${code.slice(4)} `;

    expect(await pair(at.network, at.address, typed)).not.toBeNull();
  });

  it("works up to 10 minutes, and no longer", async () => {
    const at = await setUp();
    const late = await newCode(at.organization);
    passTime(10 * minute);
    expect(await pair(at.network, at.address, late)).toBeNull();

    const inTime = await newCode(at.organization);
    passTime(9 * minute);
    expect(await pair(at.network, at.address, inTime)).not.toBeNull();
  });

  it.each([
    { guesses: 9, works: true },
    { guesses: 10, works: false },
  ])("after $guesses wrong guesses, works: $works", async ({ guesses, works }) => {
    const at = await setUp();
    const code = await newCode(at.organization);
    for (let guess = 0; guess < guesses; guess += 1) {
      expect(await pair(at.network, at.address, "WRONG234")).toBeNull();
    }
    expect((await pair(at.network, at.address, code)) !== null).toBe(works);
  });

  it("is replaced by a newer one", async () => {
    const at = await setUp();
    const old = await newCode(at.organization);
    const current = await newCode(at.organization);

    expect(await pair(at.network, at.address, old)).toBeNull();
    expect(await pair(at.network, at.address, current)).not.toBeNull();
  });

  it("is only an admin's to create, and staff's attempt leaves the current one working", async () => {
    const at = await setUp();
    const code = await newCode(at.organization);

    expect(await at.organization.createPairingCode(staffCaller)).toEqual({
      ok: false,
      reason: "forbidden",
    });
    expect(await pair(at.network, at.address, code)).not.toBeNull();
  });
});

describe("the connection", () => {
  it("shows an admin and staff whether grimstroke is paired and connected", async () => {
    const at = await setUp();
    expect(await connection(at.organization)).toBe("unpaired");

    const pairing = await paired(at);
    expect(await connection(at.organization)).toBe("disconnected");

    const connected = await connect(at.network, pairing);
    expect(await connection(at.organization)).toBe("connected");
    expect(await connection(at.organization, staffCaller)).toBe("connected");

    if (connected.ok) {
      connected.socket.close();
    }
    await vi.waitFor(async () => {
      expect(await connection(at.organization)).toBe("disconnected");
    });
  });

  it("says when its computer was paired, so a screen can tell another took its place", async () => {
    const at = await setUp();
    expect(await at.organization.grimstroke(adminCaller)).toMatchObject({ pairedAt: null });

    const start = Date.now();
    await paired(at);
    const first = await at.organization.grimstroke(adminCaller);
    passTime(minute);
    await paired(at);
    const second = await at.organization.grimstroke(adminCaller);

    const pairedAt = [first, second].map((read) => (read.ok ? read.pairedAt : null));
    expect(pairedAt[0]).toBeGreaterThanOrEqual(start);
    expect(pairedAt[1]).toBeGreaterThanOrEqual(start + minute);
  });

  it("is refused without a pairing, and with a token that is not the pairing's", async () => {
    const at = await setUp();
    const stranger = { url: at.address, token: "made-up-token" };
    expect(await connect(at.network, stranger)).toEqual({ ok: false, status: 401 });

    await paired(at);
    expect(await connect(at.network, stranger)).toEqual({ ok: false, status: 401 });
    expect(await connect(at.network, { ...stranger, token: "" })).toEqual({
      ok: false,
      status: 401,
    });
    expect(await connection(at.organization)).toBe("disconnected");
  });

  it("is refused in a version it does not speak, and the open one stays", async () => {
    const at = await setUp();
    const pairing = await paired(at);
    await connect(at.network, pairing);

    expect(await connect(at.network, pairing, ["grimstroke.v2"])).toEqual({
      ok: false,
      status: 400,
    });
    expect(await connection(at.organization)).toBe("connected");
    expect(await connect(at.network, pairing, ["grimstroke.v2", "grimstroke.v1"])).toMatchObject({
      ok: true,
      protocol: "grimstroke.v1",
    });
  });

  it("ends for the earlier computer, as revoked, when another is paired", async () => {
    const at = await setUp();
    const earlier = await paired(at);
    const open = await connect(at.network, earlier);

    const later = await paired(at);

    expect(open.ok && (await open.closed)).toBe(4003);
    expect(await connect(at.network, earlier)).toEqual({ ok: false, status: 401 });
    expect(await connect(at.network, later)).toMatchObject({ ok: true });
  });

  it("is one at a time: a new one closes the old, which is not told its token was revoked", async () => {
    const at = await setUp();
    const pairing = await paired(at);
    const old = await connect(at.network, pairing);
    await connect(at.network, pairing);

    expect(old.ok && (await old.closed)).toBe(1000);
    expect(await connection(at.organization)).toBe("connected");
  });

  it("counts as lost after 90 seconds of silence, until it pings again", async () => {
    const at = await setUp();
    const open = await connect(at.network, await paired(at));
    if (!open.ok) {
      throw new Error("the connection was refused");
    }

    passTime(91_000);
    expect(await connection(at.organization)).toBe("disconnected");

    vi.useRealTimers();
    expect(await open.ping()).toBe("pong");
    passTime(80_000);
    expect(await connection(at.organization)).toBe("connected");
  });
});
