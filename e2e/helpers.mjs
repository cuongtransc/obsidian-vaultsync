// Steps shared by the cases. Each case gets its own real sync server and a second device, "phone", which is
// the real sync engine from test/harness; the first device, "laptop", is the plugin inside a real Obsidian.
import { existsSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (process.cwd() !== root) throw new Error(`run from ${root}`);
for (const f of ["bin/sync-server", "test/_sync-engine.mjs"]) {
	if (!existsSync(join(root, f))) throw new Error(`${f} is missing: run mise run build:e2e`);
}
const { makeDevice, startServer } = await import("../test/harness/device.mjs");
const { VaultCipher } = await import("../test/_crypto.mjs");

const js = JSON.stringify;
export const PASS = "four unrelated words here";

/** A case with a server and a phone; both are gone afterwards, even when the case hits its time limit. */
export const withServer = (run) => async (t) => {
	const server = await startServer();
	const abandoned = () => { void server.stop(); rmSync(server.data, { recursive: true, force: true }); };
	process.once("exit", abandoned);
	const door = await openDoor(Number(new URL(server.url).port));
	const phone = await makeDevice(server, "phone", server.tokens.b);
	try {
		await run(t, { server, phone, door });
	} finally {
		door.shut();
		await phone.cleanup();
		await server.stop();
		process.off("exit", abandoned);
	}
};

/** The address the laptop uses: a relay that can be shut and opened again, so the server can "go away". */
async function openDoor(target) {
	const live = new Set();
	const relay = net.createServer((from) => {
		const to = net.connect(target, "127.0.0.1");
		for (const [a, b] of [[from, to], [to, from]]) {
			live.add(a);
			a.on("error", () => b.destroy()).on("close", () => { live.delete(a); b.destroy(); });
			a.pipe(b);
		}
	});
	const listen = (port) => new Promise((ok, no) => relay.once("error", no).listen(port, "127.0.0.1", ok));
	await listen(0);
	const { port } = relay.address();
	return {
		url: `http://127.0.0.1:${port}`,
		shut: () => { relay.close(); for (const s of live) s.destroy(); },
		reopen: () => listen(port),
	};
}

/** For t.start(): the laptop's saved plugin settings. */
export const settings = (changes) => (vault) =>
	writeFileSync(join(vault, ".obsidian/plugins/vaultsync/data.json"), js({ deviceName: "laptop", ...changes }));
export const linked = ({ server, door }, changes = {}) =>
	settings({ serverUrl: door.url, token: server.tokens.a, passphrase: PASS, ...changes });

/** The phone sets the vault's passphrase, as a first device does. */
export async function phoneSeals(phone) {
	const { cipher, params } = await VaultCipher.create(PASS);
	await phone.clients(null).plain.putVaultKey(params);
	phone.setCipher(cipher);
	phone.setPathCipher(await cipher.pathCipher());
}

/** The phone joins a vault that already has a passphrase. */
export async function phoneUnlocks(phone, passphrase = PASS) {
	const cipher = await VaultCipher.unlock(passphrase, await phone.clients(null).plain.getVaultKey());
	phone.setCipher(cipher);
	phone.setPathCipher(await cipher.pathCipher());
}

export const vaultKey = (phone) => phone.clients(null).plain.getVaultKey();
export const stats = (phone) => phone.clients(null).plain.stats();

export const laptopReads = (o, path) =>
	o.evaluate(`const p=${js(path)}; return await app.vault.adapter.exists(p) ? await app.vault.adapter.read(p) : null`);
export const phoneReads = (phone, path) => phone.vault.snapshotSync()[path] === undefined ? null : phone.vault.read(path);

export async function expectOnPhone(t, phone, path, want) {
	let got;
	await t.until(`phone has ${path}`, async () => { await phone.sync(); got = await phoneReads(phone, path); return got === want; }, 20000)
		.catch(() => { throw new Error(`phone, ${path}: expected ${js(want)}, got ${js(got)}\n${phone.logs.slice(-5).join("\n")}`); });
}
/** The laptop's own checks come every 15 s, so it is told to look now, as a press of the ribbon icon does. */
export async function expectOnLaptop(t, o, path, want) {
	let got;
	await t.until(`laptop has ${path}`, async () => { await syncNow(o); await t.sleep(300); got = await laptopReads(o, path); return got === want; }, 20000)
		.catch(() => { throw new Error(`laptop, ${path}: expected ${js(want)}, got ${js(got)}\n${o.logs.slice(-5).join("\n")}`); });
}

/** The plugin ignores events on a file for 1.5 s after writing it, so a change made here waits that long. */
export const settle = (t) => t.sleep(2000);

export const command = (o, id) => o.evaluate(`return app.commands.executeCommandById("vaultsync:${id}")`);
export const syncNow = (o) => command(o, "sync-now");

/** Presses a button by its text in the topmost place that has it: a notice, a dialog or the settings. */
export const press = (t, o, text, within = "body") => t.until(`button "${text}"`, () =>
	o.evaluate(`const b=[...document.querySelectorAll(${js(within)}+" button")].find(b=>b.textContent.trim()===${js(text)} && !b.disabled); b?.click(); return !!b`), 8000);

export const expectNotice = (t, o, text) => t.until(`notice "${text}"`, () =>
	o.evaluate(`return [...document.querySelectorAll(".notice")].some(n=>n.textContent.includes(${js(text)}))`), 10000);

export const openSettings = (o) => o.evaluate('app.setting.open(); app.setting.openTabById("vaultsync")');

/** Types a passphrase in the settings and leaves the field, without pressing anything. */
export const typePassphrase = (t, o, text) => t.until("passphrase field", () => o.evaluate(`
	const i=document.querySelector('input[type=password][placeholder="passphrase"]'); if(!i) return false;
	i.focus(); i.value=${js(text)}; i.dispatchEvent(new Event("input",{bubbles:true})); i.blur(); return true`), 8000);

export function equal(what, got, want) {
	if (js(got) !== js(want)) throw new Error(`${what}: expected ${js(want)}, got ${js(got)}`);
}
export function check(what, ok) {
	if (!ok) throw new Error(what);
}
