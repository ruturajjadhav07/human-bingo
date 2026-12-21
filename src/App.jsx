import { useState, useEffect } from "react";

const DEFAULT_QUESTIONS = [
  "Has sung a carol in public", "Loves plum cake", "Has been a Secret Santa",
  "Has decorated a Christmas tree", "Can name 4 of Santa's reindeer",
  "Has seen snow", "Has re-gifted a present", "Is wearing something red",
  "Has baked a cake", "Has a December birthday", "Can whistle a Christmas tune",
  "Speaks 3 or more languages", "Has a pet", "Plays an instrument",
  "Woke up before 6 a.m. today", "Has stayed up to see midnight on 24 Dec",
  "Prefers chocolate over cake", "Has made a handmade card",
  "Has travelled outside the state", "Can dance on the spot right now",
  "Has watched a Christmas movie this month", "Loves winter more than summer",
  "Has acted in a play", "Still remembers a childhood gift",
];

const MAX_SIGNS = 2; // times one person may appear on a single card
const KEY = "xmas-bingo-v1";

const load = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; }
  catch { return {}; }
};

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function makeCard(player, questions, size) {
  // a player never gets the question they submitted themselves
  const pool = shuffle(questions.filter((q) => q.by !== player));
  const total = size * size;
  const free = size % 2 ? Math.floor(total / 2) : -1;
  return Array.from({ length: total }, (_, i) =>
    i === free
      ? { text: "Free 🎄", signer: "Free", free: true }
      : { text: pool.pop().text, signer: "" }
  );
}

function hasBingo(card, size) {
  const range = [...Array(size).keys()];
  const lines = [
    ...range.map((r) => range.map((c) => r * size + c)),
    ...range.map((c) => range.map((r) => r * size + c)),
    range.map((i) => i * size + i),
    range.map((i) => i * size + (size - 1 - i)),
  ];
  return lines.some((line) => line.every((i) => card[i].signer));
}

export default function App() {
  const [saved] = useState(load);
  const [players, setPlayers] = useState(saved.players || []);
  const [questions, setQuestions] = useState(
    saved.questions || DEFAULT_QUESTIONS.map((text) => ({ text, by: "" }))
  );
  const [size, setSize] = useState(saved.size || 3);
  const [cards, setCards] = useState(saved.cards || {});
  const [winners, setWinners] = useState(saved.winners || []);
  const [current, setCurrent] = useState("");
  const [name, setName] = useState("");
  const [question, setQuestion] = useState("");
  const [author, setAuthor] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ players, questions, size, cards, winners }));
    } catch { /* storage unavailable: game still works */ }
  }, [players, questions, size, cards, winners]);

  const playing = Object.keys(cards).length > 0;
  const active = cards[current] ? current : Object.keys(cards)[0];

  const addPlayer = (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n || players.some((p) => p.toLowerCase() === n.toLowerCase())) return;
    setPlayers([...players, n]);
    setName("");
  };

  const addQuestion = (e) => {
    e.preventDefault();
    const text = question.trim();
    if (!text || questions.some((q) => q.text.toLowerCase() === text.toLowerCase())) return;
    setQuestions([...questions, { text, by: author }]);
    setQuestion("");
  };

  const removePlayer = (p) => {
    setPlayers(players.filter((x) => x !== p));
    if (author === p) setAuthor("");
  };

  const needed = size * size - (size % 2);
  const shortFor = players.find(
    (p) => questions.filter((q) => q.by !== p).length < needed
  );
  const problem =
    players.length < 3 ? "Add at least 3 players."
    : shortFor ? `Add more questions. Each card needs ${needed}.`
    : "";

  const start = () => {
    setCards(Object.fromEntries(players.map((p) => [p, makeCard(p, questions, size)])));
    setWinners([]);
    setCurrent(players[0]);
  };

  const sign = (index, signer) => {
    const card = cards[active].map((cell, i) => (i === index ? { ...cell, signer } : cell));
    setCards({ ...cards, [active]: card });
    const won = hasBingo(card, size);
    setWinners((w) =>
      won ? (w.includes(active) ? w : [...w, active]) : w.filter((x) => x !== active)
    );
  };

  const endGame = () => { setCards({}); setWinners([]); };

  return (
    <main>
      <style>{CSS}</style>
      <h1>🎅 Christmas Human Bingo</h1>

      {!playing ? (
        <>
          <section>
            <h2>Players ({players.length})</h2>
            <form onSubmit={addPlayer}>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Player name" />
              <button>Add player</button>
            </form>
            <ul className="chips">
              {players.map((p) => (
                <li key={p}>{p} <button className="x" aria-label={`Remove ${p}`} onClick={() => removePlayer(p)}>✕</button></li>
              ))}
            </ul>
          </section>

          <section>
            <h2>Questions ({questions.length})</h2>
            <form onSubmit={addQuestion}>
              <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Has met a celebrity" aria-label="Question" />
              <select value={author} onChange={(e) => setAuthor(e.target.value)} aria-label="Suggested by">
                <option value="">Suggested by: host</option>
                {players.map((p) => <option key={p}>{p}</option>)}
              </select>
              <button>Add question</button>
            </form>
            <ul className="list">
              {questions.map((q) => (
                <li key={q.text}>
                  <span>{q.text}{q.by && <small> (from {q.by})</small>}</span>
                  <button className="x" aria-label={`Remove ${q.text}`} onClick={() => setQuestions(questions.filter((x) => x !== q))}>✕</button>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <label>Card size{" "}
              <select value={size} onChange={(e) => setSize(Number(e.target.value))}>
                <option value={3}>3 × 3</option>
                <option value={4}>4 × 4</option>
                <option value={5}>5 × 5</option>
              </select>
            </label>
            <button disabled={!!problem} onClick={start}>Start game</button>
            {problem && <p>{problem}</p>}
          </section>
        </>
      ) : (
        <section>
          {winners.length > 0 && (
            <p className="win" role="status">🎉 Bingo! {winners.map((w, i) => `${i + 1}. ${w}`).join("  ")}</p>
          )}
          <label>Card of{" "}
            <select value={active} onChange={(e) => setCurrent(e.target.value)}>
              {Object.keys(cards).map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <div className="grid" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
            {cards[active].map((cell, i) => (
              <div key={`${active}-${i}`} className={cell.signer ? "cell done" : "cell"}>
                <span>{cell.text}</span>
                {!cell.free && (
                  <select value={cell.signer} onChange={(e) => sign(i, e.target.value)} aria-label={`Who matches: ${cell.text}`}>
                    <option value="">Who?</option>
                    {Object.keys(cards)
                      .filter((p) => p !== active)
                      .filter((p) => p === cell.signer || cards[active].filter((c) => c.signer === p).length < MAX_SIGNS)
                      .map((p) => <option key={p}>{p}</option>)}
                  </select>
                )}
              </div>
            ))}
          </div>
          <button onClick={endGame}>End game and edit setup</button>
        </section>
      )}
    </main>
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
button:disabled { opacity:.45; cursor:not-allowed; }
.x { background:none; color:#c62828; padding:2px 6px; }
ul { list-style:none; padding:0; }
.chips { display:flex; flex-wrap:wrap; gap:8px; }
.chips li { background:#f6e3a1; padding:4px 10px; border-radius:20px; }
.list { max-height:220px; overflow:auto; }
.list li { display:flex; justify-content:space-between; border-bottom:1px solid #eee; padding:4px 0; }
.grid { display:grid; gap:6px; margin:16px 0; }
.cell { min-height:100px; display:flex; flex-direction:column; justify-content:space-between; text-align:center; gap:6px; padding:6px; border:2px dashed #0f4c3a; border-radius:8px; font-size:.8rem; overflow-wrap:anywhere; }
.cell select { width:100%; padding:4px; }
.done { background:#f6e3a1; border-style:solid; }
.win { background:#f6e3a1; padding:12px; border-radius:6px; font-weight:bold; }
`;