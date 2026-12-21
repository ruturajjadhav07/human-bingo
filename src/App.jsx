import { useState, useEffect } from "react";
import { ref, onValue, get, set, update, push, remove, serverTimestamp } from "firebase/database";
import { db } from "./firebase";

const DEFAULTS = [
  "Has sung a carol in public", "Loves plum cake", "Has been a Secret Santa",
  "Has decorated a Christmas tree", "Can name 4 reindeer", "Has seen snow",
  "Has re-gifted a present", "Is wearing something red", "Has baked a cake",
  "Has a December birthday", "Can whistle a Christmas tune", "Speaks 3+ languages",
  "Has a pet", "Plays an instrument", "Woke up before 6 a.m. today",
  "Has stayed up till midnight on 24 Dec", "Has made a handmade card",
  "Can dance right now", "Watched a Christmas movie this month",
  "Loves winter more than summer", "Has acted in a play", "Prefers chocolate over cake",
  "Has travelled outside the state", "Remembers a childhood gift",
];

const MAX_SIGNS = 2;

// each browser gets a permanent id, so a refresh keeps your card
const newId = () => Math.random().toString(36).slice(2, 10);
const myId = localStorage.getItem("bingo-id") || newId();
localStorage.setItem("bingo-id", myId);

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const needed = (size) => size * size - (size % 2);

function makeCard(pid, questions, size) {
  const pool = shuffle(Object.values(questions).filter((q) => q.by !== pid));
  const free = size % 2 ? Math.floor((size * size) / 2) : -1;
  return Array.from({ length: size * size }, (_, i) =>
    i === free ? { text: "Free 🎄", signer: "free" } : { text: pool.pop().text, signer: "" }
  );
}

function hasBingo(card, size) {
  const r = [...Array(size).keys()];
  return [
    ...r.map((y) => r.map((x) => y * size + x)),
    ...r.map((x) => r.map((y) => y * size + x)),
    r.map((i) => i * size + i),
    r.map((i) => i * size + size - 1 - i),
  ].some((line) => line.every((i) => card[i].signer));
}

export default function App() {
  const [code, setCode] = useState(
    new URLSearchParams(window.location.search).get("room") || ""
  );
  const [room, setRoom] = useState(undefined);
  const [name, setName] = useState("");
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");

  // live sync: runs again on every change made by anyone
  useEffect(() => {
    if (!code) return;
    return onValue(
      ref(db, `rooms/${code}`),
      (snap) => setRoom(snap.val()),
      () => setError("Could not reach the game. Check the Firebase setup.")
    );
  }, [code]);

  const path = (p = "") => ref(db, `rooms/${code}${p}`);

  const createRoom = async () => {
    const newCode = newId().slice(0, 5).toUpperCase();
    const questions = Object.fromEntries(DEFAULTS.map((text, i) => [`d${i}`, { text, by: "" }]));
    try {
      await set(ref(db, `rooms/${newCode}`), { host: myId, status: "lobby", size: 3, questions });
      window.history.replaceState(null, "", `?room=${newCode}`);
      setCode(newCode);
    } catch {
      setError("Could not create the game. Check the Firebase config and rules.");
    }
  };

  const shell = (content) => (
    <main>
      <style>{CSS}</style>
      <h1>🎅 Christmas Human Bingo</h1>
      {error && <section role="alert">{error}</section>}
      {content}
    </main>
  );

  if (!code) return shell(<section><button onClick={createRoom}>Create a new game</button></section>);
  if (room === undefined) return shell(<section>Loading…</section>);
  if (room === null) return shell(<section>Game not found. Check the link.</section>);

  const { host, status, size, questions = {}, players = {} } = room;
  const isHost = host === myId;
  const me = players[myId];
  const list = Object.entries(players);

  const join = async (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const snap = await get(path("/players"));
    const taken = Object.values(snap.val() || {}).some((p) => p.name.toLowerCase() === n.toLowerCase());
    if (taken) return setError("That name is taken. Try another.");
    setError("");
    // late joiners get a card straight away
    const card = status === "playing" ? makeCard(myId, questions, size) : null;
    await set(path(`/players/${myId}`), { name: n, card });
  };

  const addQuestion = async (e) => {
    e.preventDefault();
    const text = question.trim();
    if (!text) return;
    setQuestion("");
    await set(push(path("/questions")), { text, by: myId });
  };

  const usable = (pid) => Object.values(questions).filter((q) => q.by !== pid).length;
  const canStart = list.length >= 3 && list.every(([pid]) => usable(pid) >= needed(size));

  const start = () => {
    const changes = { status: "playing" };
    list.forEach(([pid]) => {
      changes[`players/${pid}/card`] = makeCard(pid, questions, size);
      changes[`players/${pid}/wonAt`] = null;
    });
    update(path(), changes);
  };

  const sign = (index, signer) => {
    const card = me.card.map((c, i) => (i === index ? { ...c, signer } : c));
    const wonAt = hasBingo(card, size) ? me.wonAt || serverTimestamp() : null;
    update(path(`/players/${myId}`), { card, wonAt });
  };

  const winners = list.filter(([, p]) => p.wonAt).sort((a, b) => a[1].wonAt - b[1].wonAt);

  return shell(
    <>
      {isHost && (
        <section>
          <p>Game code: <b>{code}</b></p>
          <button onClick={() => navigator.clipboard.writeText(window.location.href).catch(() => setError("Copy the link from the address bar."))}>
            Copy invite link
          </button>
          {status === "playing" && <button onClick={() => update(path(), { status: "lobby" })}>Back to setup</button>}
        </section>
      )}

      {!me && (
        <section>
          <h2>Join the game</h2>
          <form onSubmit={join}>
            <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" />
            <button>Join</button>
          </form>
        </section>
      )}

      {status === "lobby" && (
        <section>
          <h2>Players joined ({list.length})</h2>
          <p>{list.map(([, p]) => p.name).join(", ") || "No one yet"}</p>
          {me && !isHost && <p>Waiting for the host to start…</p>}
        </section>
      )}

      {status === "lobby" && isHost && (
        <section>
          <h2>Questions ({Object.keys(questions).length})</h2>
          <form onSubmit={addQuestion}>
            <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Has met a celebrity" aria-label="Question" />
            <button>Add question</button>
          </form>
          <ul>
            {Object.entries(questions).map(([id, q]) => (
              <li key={id}>
                {q.text}
                <button className="x" aria-label={`Remove ${q.text}`} onClick={() => remove(path(`/questions/${id}`))}>✕</button>
              </li>
            ))}
          </ul>
          <label>Card size{" "}
            <select value={size} onChange={(e) => update(path(), { size: Number(e.target.value) })}>
              <option value={3}>3 × 3</option>
              <option value={4}>4 × 4</option>
              <option value={5}>5 × 5</option>
            </select>
          </label>
          <button disabled={!canStart} onClick={start}>Start game</button>
          {!canStart && <p>Needs 3+ players and {needed(size)}+ questions for each card.</p>}
        </section>
      )}

      {status === "playing" && me?.card && (
        <section>
          <h2>{me.name}’s card</h2>
          <div className="grid" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
            {me.card.map((cell, i) => (
              <div key={i} className={cell.signer ? "cell done" : "cell"}>
                <span>{cell.text}</span>
                {cell.signer !== "free" && (
                  <select value={cell.signer} onChange={(e) => sign(i, e.target.value)} aria-label={`Who matches: ${cell.text}`}>
                    <option value="">Who?</option>
                    {list
                      .filter(([pid]) => pid !== myId)
                      .filter(([pid]) => pid === cell.signer || me.card.filter((c) => c.signer === pid).length < MAX_SIGNS)
                      .map(([pid, p]) => <option key={pid} value={pid}>{p.name}</option>)}
                  </select>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {status === "playing" && (
        <section>
          <h2>Live scores</h2>
          {winners.map(([pid, p], i) => <p key={pid} className="win">🎉 #{i + 1} {p.name}: Bingo!</p>)}
          <ul>
            {list.filter(([, p]) => p.card).map(([pid, p]) => (
              <li key={pid}>{p.name}<span>{p.card.filter((c) => c.signer && c.signer !== "free").length} / {needed(size)}</span></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const CSS = `
body { margin:0; background:#0f4c3a; font-family:Verdana, sans-serif; }
main { max-width:720px; margin:auto; padding:16px; }
h1 { color:#fff; font-family:Georgia, serif; text-align:center; }
h2 { margin-top:0; font-size:1.1rem; }
section { background:#fff; color:#1d2b25; border-top:8px solid #c62828; border-radius:8px; padding:16px; margin-bottom:16px; }
form { display:flex; flex-wrap:wrap; gap:8px; }
input, select, button { font:inherit; padding:8px; border-radius:6px; border:1px solid #9aa8a1; max-width:100%; }
input { flex:1; min-width:160px; }
button { background:#c62828; color:#fff; border:0; cursor:pointer; margin:4px; }
button:disabled { opacity:.45; }
.x { background:none; color:#c62828; }
ul { list-style:none; padding:0; max-height:240px; overflow:auto; }
li { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #eee; padding:4px 0; }
.grid { display:grid; gap:6px; }
.cell { min-height:100px; display:flex; flex-direction:column; justify-content:space-between; text-align:center; gap:6px; padding:6px; border:2px dashed #0f4c3a; border-radius:8px; font-size:.8rem; overflow-wrap:anywhere; }
.cell select { width:100%; padding:4px; }
.done, .win { background:#f6e3a1; }
.done { border-style:solid; }
.win { padding:8px; border-radius:6px; }
`;