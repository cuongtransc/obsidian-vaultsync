// The server goes away and comes back while Obsidian runs: said once, the edit waits, and a restart sends nothing twice.
import { equal, expectNotice, expectOnLaptop, expectOnPhone, linked, phoneSeals, settle, stats, syncNow, withServer } from "../helpers.mjs";

const notices = (o) => o.evaluate('return [...document.querySelectorAll(".notice")].filter(n=>n.textContent.includes("no answer from")).length');

export default withServer(async (t, w) => {
	const { phone, door } = w;
	await phoneSeals(phone);
	await phone.edit("log.md", "one\n");
	await phone.sync();
	let o = await t.start(linked(w));
	await expectOnLaptop(t, o, "log.md", "one\n");
	await expectOnPhone(t, phone, "Welcome.md", await o.evaluate('return await app.vault.adapter.read("Welcome.md")'));

	await settle(t);
	door.shut();
	await o.evaluate('await app.vault.modify(app.vault.getFileByPath("log.md"), "one\\ntwo\\n")');
	await syncNow(o);
	await expectNotice(t, o, "no answer from");
	await syncNow(o);
	await t.sleep(1000);
	equal("notices about the server", await notices(o), 1);

	await door.reopen();
	await syncNow(o);
	await expectOnPhone(t, phone, "log.md", "one\ntwo\n");

	const { seq } = await stats(phone);
	o = await t.start();
	await expectOnLaptop(t, o, "log.md", "one\ntwo\n");
	await t.sleep(3000);
	equal("server changes after a restart with nothing new", (await stats(phone)).seq, seq);
});
