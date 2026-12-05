import { useState } from "react";
import PageHeader from "../components/PageHeader";
import { api } from "../services/api";

const FAQ = [
  {
    q: "How do I join a club?",
    a: "Open My Clubs, go to Discover and press Join, or open any club page and press Join club. Owners are notified when you join.",
  },
  {
    q: "How do I join a game?",
    a: "Open the game from Home or a club page. If the host takes payment on site, you join instantly (or go on the waitlist when it's full). If the host asks for online payment, you send a request first.",
  },
  {
    q: "How does paying online work?",
    a: "Press Request to join, then open the Payment tab. Send the fee to the host's account, copy the payment note into your transfer, and upload a screenshot of your receipt. Your slot is yours once the host confirms it.",
  },
  {
    q: "What is the waitlist?",
    a: "When a pay-on-site game is full you can join the waitlist. If someone leaves, the first person in line moves up automatically and gets a notification.",
  },
  {
    q: "How do I host a game?",
    a: "Club owners can open their club page, go to Activities and press Host a game. You choose the slots, the fee, and whether players pay on site or online first.",
  },
  {
    q: "How do I confirm someone's payment?",
    a: "Open the game and go to Participants. Each request shows the receipt photo. Press Confirm slot once you have received the money, or Decline to remove the request.",
  },
  {
    q: "Can I change my photo or password?",
    a: "Yes. Open Settings from the menu under your picture.",
  },
];

export default function HelpPage() {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.support({ subject, body });
      setSubject("");
      setBody("");
      setNotice("Sent. Replies will appear in your Inbox under Support.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const input =
    "mt-1 w-full rounded-xl border border-[#D7E4F7] bg-white px-4 py-2.5 text-sm text-[#1F2437] outline-none focus:border-[#34D974]";

  return (
    <main className="min-h-screen bg-[#F0F6FE]">
      <PageHeader title="Help" subtitle="Answers and a way to reach us" />
      <div className="mx-auto max-w-3xl space-y-6 px-4 pb-24 pt-5">
        <section className="overflow-hidden rounded-2xl border border-[#D7E4F7] bg-white">
          <h2 className="border-b border-[#E3ECF8] px-5 py-4 text-lg font-black text-[#1F2437]">Frequently asked questions</h2>
          {FAQ.map((f) => (
            <details key={f.q} className="group border-b border-[#E3ECF8] last:border-b-0">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-bold text-[#1F2437] hover:bg-[#F0F6FE]">
                {f.q}
                <span className="text-[#3B3BDB] transition group-open:rotate-45">+</span>
              </summary>
              <p className="px-5 pb-4 text-sm text-[#5B6478]">{f.a}</p>
            </details>
          ))}
        </section>

        <section className="rounded-2xl border border-[#D7E4F7] bg-white p-5">
          <h2 className="text-lg font-black text-[#1F2437]">Contact support</h2>
          <p className="mt-1 text-sm text-[#5B6478]">Can't find your answer? Send us a message.</p>
          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-[#FDE2DC] px-4 py-3 text-sm font-semibold text-[#8A2F10]">
              {error}
            </p>
          )}
          {notice && <p className="mt-3 rounded-xl bg-[#E1F9EB] px-4 py-3 text-sm font-semibold text-[#0A8A66]">{notice}</p>}
          <form onSubmit={send} className="mt-4 space-y-4">
            <label className="block">
              <span className="text-sm font-semibold text-[#1F2437]">Subject</span>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What do you need help with?" className={input} />
            </label>
            <label className="block">
              <span className="text-sm font-semibold text-[#1F2437]">Message</span>
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={5} required className={input} />
            </label>
            <button
              disabled={busy || !body.trim()}
              className="rounded-xl bg-[#3B3BDB] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#2E2EB8] disabled:opacity-50"
            >
              {busy ? "Sending..." : "Send message"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}