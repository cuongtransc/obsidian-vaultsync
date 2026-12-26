// Obsidian started before the network: once the server answers, the vault unlocks and syncs without a restart.
import { expectOnLaptop, expectOnPhone, linked, phoneSeals, withServer } from "../helpers.mjs";

export default withServer(async (t, w) => {
	const { phone, door } = w;
	await phoneSeals(phone);
	await phone.edit("a.md", "from the phone\n");
	await phone.sync();
	door.shut();
	const o = await t.start(linked(w));
	await t.until("the first attempt has failed", () => o.evaluate("return app.plugins.plugins.vaultsync.isLocked()"), 8000);
	await o.evaluate('await app.vault.create("b.md", "written offline\\n")');
	await door.reopen();
	await expectOnLaptop(t, o, "a.md", "from the phone\n");
	await expectOnPhone(t, phone, "b.md", "written offline\n");
});
