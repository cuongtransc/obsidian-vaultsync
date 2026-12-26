// Joining with a wrong passphrase moves nothing either way; the right one, typed in the settings, starts the sync.
import { PASS, equal, expectNotice, expectOnLaptop, expectOnPhone, laptopReads, linked, openSettings, phoneSeals, press, stats, syncNow, typePassphrase, withServer } from "../helpers.mjs";

export default withServer(async (t, w) => {
	const { phone } = w;
	await phoneSeals(phone);
	await phone.edit("secret.md", "from the phone\n");
	await phone.sync();
	const before = (await stats(phone)).seq;

	const o = await t.start(linked(w, { passphrase: "not the passphrase" }));
	await syncNow(o);
	await expectNotice(t, o, "Enter the passphrase to unlock");
	await o.evaluate('await app.vault.create("mine.md", "from the laptop\\n")');
	await t.sleep(3500);
	await syncNow(o);
	await t.sleep(500);
	equal("server changes while locked", (await stats(phone)).seq, before);
	equal("the phone's note on a locked laptop", await laptopReads(o, "secret.md"), null);
	equal("files in the locked vault", await o.evaluate("return app.vault.getFiles().map(f=>f.path).sort()"), ["Welcome.md", "mine.md"]);

	await openSettings(o);
	await typePassphrase(t, o, PASS);
	await press(t, o, "Unlock & sync").catch(() => {}); // leaving the field may have unlocked it already
	await expectOnLaptop(t, o, "secret.md", "from the phone\n");
	await expectOnPhone(t, phone, "mine.md", "from the laptop\n");
});
