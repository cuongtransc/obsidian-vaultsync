// A device started while another one is encrypting the vault waits, then joins by itself when that is done.
import { equal, expectOnLaptop, linked, phoneSeals, stats, withServer } from "../helpers.mjs";

export default withServer(async (t, w) => {
	const { phone } = w;
	await phoneSeals(phone);
	const plain = phone.clients(null).plain;
	await plain.setMigration();
	const { seq } = await stats(phone);
	const o = await t.start(linked(w));
	await t.until("the laptop says it is waiting", () => o.evaluate('return app.plugins.plugins.vaultsync.statusLine().includes("turned on from phone")'), 8000);
	equal("server changes while it waits", (await stats(phone)).seq, seq);
	await plain.clearMigration();
	await phone.edit("a.md", "from the phone\n");
	await phone.sync();
	await expectOnLaptop(t, o, "a.md", "from the phone\n");
});
