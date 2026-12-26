// A one-time link sets up a fresh device and opens the settings at the passphrase; used again, it is refused.
import { PASS, equal, expectNotice, expectOnLaptop, phoneSeals, press, settings, typePassphrase, withServer } from "../helpers.mjs";

/** What Obsidian does with an obsidian://vaultsync-setup link, without asking macOS to open one. */
const openLink = (o, params) => o.evaluate(`const h=app.workspace.protocolHandler.handlers.get("vaultsync-setup"); if(!h) throw new Error("no handler for the link"); h(${JSON.stringify({ action: "vaultsync-setup", ...params })})`);
const saved = (o) => o.evaluate('return JSON.parse(await app.vault.adapter.read(".obsidian/plugins/vaultsync/data.json"))');

export default withServer(async (t, w) => {
	const { phone, door } = w;
	await phoneSeals(phone);
	await phone.edit("hello.md", "from the phone\n");
	await phone.sync();
	const { code } = await phone.clients(null).plain.createJoin("tablet");

	let o = await t.start(settings({}));
	await openLink(o, { url: door.url, code });
	await expectNotice(t, o, "which is encrypted");
	const { token, deviceName } = await saved(o);
	equal("device name from the link", deviceName, "tablet");
	if (!token || Object.values(w.server.tokens).includes(token)) throw new Error("the link did not give this device its own token");
	await typePassphrase(t, o, PASS);
	await press(t, o, "Unlock & sync").catch(() => {}); // leaving the field may have unlocked it already
	await expectOnLaptop(t, o, "hello.md", "from the phone\n");

	await openLink(o, { url: door.url, code });
	await expectNotice(t, o, "expired or was already used");
	equal("token after a spent link", (await saved(o)).token, token);
});
