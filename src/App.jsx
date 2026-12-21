import { useState, useEffect } from "react";
import { ref, onValue, get, set, update, push, remove, runTransaction, serverTimestamp } from "firebase/database";
import { db } from "./firebase";

const SIZE = 4;       // change to 5 for five boxes in a line
const MAX_SIGNS = 2;  // times one person can appear on a card
const FREE = SIZE % 2 ? Math.floor((SIZE * SIZE) / 2) : -1;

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

const newId = () => Math.random().toString(36).slice(2, 10);
const myId = localStorage.getItem("bingo-id") || newId();
localStorage.setItem("bingo-id", myId);

function makeCard(questions) {
  const pool = Object.values(questions);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return Array.from({ length: SIZE * SIZE }, (_, i) =>
    i === FREE ? { text: "Free 🎄", who: "", ok: true } : { text: pool.pop(), who: "", ok: false }
  );
}

function hasBingo(card) {
  const r = [...Array(SIZE).keys()];
  return [
    ...r.map((y) => r.map((x) => y * SIZE + x)),
    ...r.map((x) => r.map((y) => y * SIZE + x)),
    r.map((i) => i * SIZE + i),
    r.map((i) => i * SIZE + SIZE - 1 - i),
  ].some((line) => line.every((i) => card[i].ok));
}

export default function App() {
  const [code, setCode] = useState(new URLSearchParams(window.location.search).get("room") || "");
  const [room, setRoom] = useState(undefined);
  const [typed, setTyped] = useState("");
  const [name, setName] = useState("");
  const [question, setQuestion] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!code) return;
    setRoom(undefined);
    return onValue(
      ref(db, `rooms/${code}`),
      (snap) => setRoom(snap.val()),
      () => setMessage("Could not reach the game. Check the database rules.")
    );
  }, [code]);

  const path = (p = "") => ref(db, `rooms/${code}${p}`);

  const openRoom = (c) => {
    window.history.replaceState(null, "", c ? `?room=${c}` : window.location.pathname);
    setMessage("");
    setCode(c);
  };

  const createRoom = async () => {
    const c = newId().slice(0, 5).toUpperCase();
    const questions = Object.fromEntries(DEFAULTS.map((q, i) => [`d${i}`, q]));
    try {
      await set(ref(db, `rooms/${c}`), { host: myId, status: "lobby", questions });
      openRoom(c);
    } catch {
      setMessage("Could not create the game. Check the database rules.");
    }
  };

  const shell = (content) => (
    <main>
      <style>{CSS}</style>
      <h1>🎅 Christmas Bingo</h1>
      {message && <section role="status">{message}</section>}
      {content}
    </main>
  );

  if (!code) return shell(
    <section>
      <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) openRoom(typed.trim().toUpperCase()); }}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Game code" aria-label="Game code" />
        <button>Join game</button>
      </form>
      <button onClick={createRoom}>Create a new game</button>
    </section>
  );
  if (room === undefined) return shell(<section>Loading…</section>);
  if (room === null) return shell(
    <section>Game not found. <button onClick={() => openRoom("")}>Try another code</button></section>
  );

  const { host, status, questions = {}, players = {}, winners = {} } = room;
  const isHost = host === myId;
  const me = players[myId];
  const list = Object.entries(players);
  const total = SIZE * SIZE - (FREE >= 0 ? 1 : 0);
  const ranking = Object.entries(winners).sort((a, b) => a[1] - b[1]);

  const requests = list.flatMap(([pid, p]) =>
    (p.card || []).map((c, i) => ({ pid, i, from: p.name, ...c })).filter((c) => c.who === myId && !c.ok)
  );

  const join = async (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    const snap = await get(path("/players"));
    if (Object.values(snap.val() || {}).some((p) => p.name.toLowerCase() === n.toLowerCase()))
      return setMessage("That name is taken. Try another.");
    setMessage("");
    await set(path(`/players/${myId}`), {
      name: n, card: status === "playing" ? makeCard(questions) : null,
    });
  };

  const addQuestion = async (e) => {
    e.preventDefault();
    const q = question.trim();
    if (!q) return;
    setQuestion("");
    await set(push(path("/questions")), q);
  };

  const canStart = list.length >= 3 && Object.keys(questions).length >= total;

  const start = () => {
    const changes = { status: "playing", winners: null };
    list.forEach(([pid]) => { changes[`players/${pid}/card`] = makeCard(questions); });
    update(path(), changes);
  };

  const ask = (i, who) => update(path(`/players/${myId}/card/${i}`), { who, ok: false });

  // only answers if the request is still addressed to me
  const answer = ({ pid, i }, yes) =>
    runTransaction(path(`/players/${pid}/card/${i}`), (c) =>
      c && c.who === myId ? { ...c, ok: yes, who: yes ? myId : "" } : c
    );

  const callBingo = async () => {
    const snap = await get(path(`/players/${myId}/card`)); // check the saved card
    if (!hasBingo(snap.val())) return setMessage("Not yet. You need a full line of confirmed boxes.");
    setMessage("");
    await set(path(`/winners/${myId}`), serverTimestamp());
  };

  return shell(
    <>
      <section>
        Game code: <b>{code}</b>
        {isHost && (
          <>
            <button onClick={() => navigator.clipboard.writeText(window.location.href).catch(() => setMessage("Copy the link from the address bar."))}>Copy invite link</button>
            {status === "playing" && (
              <button onClick={() => update(path(), { status: "lobby" })}>Back to setup</button>
            )}
          </>
        )}
      </section>

      {ranking.map(([pid], i) => (
        <section key={pid} className="win">🎉 #{i + 1} {players[pid]?.name} got BINGO!</section>
      ))}

      {!me && (
        <section>
          <form onSubmit={join}>
            <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" />
            <button>Enter room</button>
          </form>
        </section>
      )}

      {status === "lobby" && (
        <section>
          <h2>Players ({list.length})</h2>
          <p>{list.map(([, p]) => p.name).join(", ") || "No one yet"}</p>
          {!isHost && me && <p>Waiting for the host to start…</p>}
        </section>
      )}

      {status === "lobby" && isHost && (
        <section>
          <h2>Questions ({Object.keys(questions).length})</h2>
          <form onSubmit={addQuestion}>
            <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="New question" aria-label="New question" />
            <button>Add question</button>
          </form>
          <ul>
            {Object.entries(questions).map(([id, q]) => (
              <li key={id}>{q}<button aria-label={`Remove ${q}`} onClick={() => remove(path(`/questions/${id}`))}>✕</button></li>
            ))}
          </ul>
          <button disabled={!canStart} onClick={start}>Start game</button>
          {!canStart && <p>Needs 3+ players and {total}+ questions.</p>}
        </section>
      )}

      {status === "playing" && requests.map((r) => (
        <section key={`${r.pid}-${r.i}`} role="alert">
          <p><b>{r.from}</b> says you match: “{r.text}”</p>
          <button onClick={() => answer(r, true)}>Yes, that’s me</button>
          <button onClick={() => answer(r, false)}>No</button>
        </section>
      ))}

      {status === "playing" && me?.card && (
        <section>
          <h2>{me.name}’s card</h2>
          <div className="grid">
            {me.card.map((cell, i) => (
              <div key={i} className={cell.ok ? "cell done" : "cell"}>
                <span>{cell.text}</span>
                {i === FREE ? null : cell.ok ? (
                  <b>✅ {players[cell.who]?.name}</b>
                ) : (
                  <>
                    <select value={cell.who} onChange={(e) => ask(i, e.target.value)} aria-label={`Who matches: ${cell.text}`}>
                      <option value="">Who?</option>
                      {list
                        .filter(([pid]) => pid !== myId)
                        .filter(([pid]) => pid === cell.who || me.card.filter((c) => c.who === pid).length < MAX_SIGNS)
                        .map(([pid, p]) => <option key={pid} value={pid}>{p.name}</option>)}
                    </select>
                    {cell.who && <small>⏳ Waiting</small>}
                  </>
                )}
              </div>
            ))}
          </div>
          {!winners[myId] && <button className="bingo" onClick={callBingo}>BINGO!</button>}
        </section>
      )}
    </>
  );
}

const CSS = `
body { margin:0; background:#0f4c3a; font-family:Verdana, sans-serif; }
main { max-width:720px; margin:auto; padding:12px; }
h1 { color:#fff; font-family:Georgia, serif; text-align:center; }
h2 { margin-top:0; font-size:1.1rem; }
section { background:#fff; color:#1d2b25; border-top:8px solid #c62828; border-radius:8px; padding:12px; margin-bottom:12px; }
form { display:flex; flex-wrap:wrap; gap:8px; }
input, select, button { font:inherit; padding:8px; border-radius:6px; border:1px solid #9aa8a1; max-width:100%; }
input { flex:1; min-width:140px; }
button { background:#c62828; color:#fff; border:0; cursor:pointer; margin:4px; }
button:disabled { opacity:.45; }
ul { list-style:none; padding:0; max-height:220px; overflow:auto; }
li { display:flex; justify-content:space-between; border-bottom:1px solid #eee; }
.grid { display:grid; grid-template-columns:repeat(${SIZE}, minmax(0, 1fr)); gap:4px; }
.cell { min-height:110px; display:flex; flex-direction:column; justify-content:space-between; gap:4px; text-align:center; padding:4px; border:2px dashed #0f4c3a; border-radius:8px; font-size:.7rem; overflow-wrap:anywhere; }
.cell select { width:100%; padding:2px; }
.done, .win { background:#f6e3a1; }
.done { border-style:solid; }
.bingo { width:100%; font-size:1.4rem; margin:12px 0 0; }
`;