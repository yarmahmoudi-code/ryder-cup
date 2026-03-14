import { useState, useEffect } from "react";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, collection, onSnapshot, updateDoc, deleteDoc, addDoc } from "firebase/firestore";

// ─────────────────────────────────────────────────────────────
// 🔧 PASTE YOUR FIREBASE CONFIG HERE
// ─────────────────────────────────────────────────────────────
const firebaseConfig = {
apiKey: "AIzaSyDDs2IcifXY9NkY7pKLvJ88vCeuWp8sXdw",
authDomain: "ryder-cup-da181.firebaseapp.com",
databaseURL: "https://ryder-cup-da181-default-rtdb.firebaseio.com",
projectId: "ryder-cup-da181",
storageBucket: "ryder-cup-da181.firebasestorage.app",
messagingSenderId: "491343761422",
appId: "1:491343761422:web:0d7d1de24ab778b3646c5f",
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);

// ─────────────────────────────────────────────────────────────
// CONSTANTS & HELPERS
// ─────────────────────────────────────────────────────────────
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
const mapsDir = (a) => a && window.open(`https://maps.google.com/?q=${encodeURIComponent(a)}`, "_blank");
const mapsRoute = (a, b) => window.open(`https://maps.google.com/maps?saddr=${encodeURIComponent(a)}&daddr=${encodeURIComponent(b)}`, "_blank");
const weatherUrl = (loc) => loc && window.open(`https://weather.com/weather/tenday/l/${encodeURIComponent(loc)}`, "_blank");

const PLAYER_COLORS = ["#2d6a4f","#1b4332","#40916c","#52b788","#74c69d","#d62828","#f77f00","#023e8a"];
const PLAYER_EMOJIS = ["🏌️","⛳","🍺","🤙","💪","🔥","🎯","👊","😎","🏆","🦅","💀"];
const FORMATS = ["Strokeplay","Matchplay","Stableford","Scramble","Skins","Best Ball","Fourball","Foursomes"];
const SUPPLY_CATS = ["🍺 Drinks","🥪 Food","🧴 Gear","💊 Medical","🎒 Other"];
const BET_TYPES = ["Closest to Pin","Longest Drive","Lowest Round","Match Bet","Skin","Birdie Pool","Custom"];

// Weather API – uses Open-Meteo (free, no key needed) + geocoding
async function fetchWeather(location) {
  try {
    const geo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1`);
    const gd = await geo.json();
    if (!gd.results?.length) return null;
    const { latitude, longitude, name, country } = gd.results[0];
    const wx = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weathercode&timezone=auto&forecast_days=7`);
    const wd = await wx.json();
    return { name, country, daily: wd.daily };
  } catch { return null; }
}

function wmoIcon(code) {
  if (code === 0) return "☀️";
  if (code <= 3) return "⛅";
  if (code <= 48) return "🌫️";
  if (code <= 67) return "🌧️";
  if (code <= 77) return "❄️";
  if (code <= 82) return "🌦️";
  return "⛈️";
}

// ─────────────────────────────────────────────────────────────
// DEMO SEED DATA
// ─────────────────────────────────────────────────────────────
const SEED_TRIP = {
  name: "Ryder Cup",
  dates: "June 15–19, 2026",
  createdAt: Date.now(),
  members: [
    { id: "m1", name: "Crawford", emoji: "🏌️", color: "#2d6a4f", handicap: null },
    { id: "m2", name: "Mike",     emoji: "⛳", color: "#1b4332", handicap: null },
    { id: "m3", name: "Tommy",    emoji: "🍺", color: "#40916c", handicap: null },
    { id: "m4", name: "Bobby",    emoji: "🔥", color: "#d62828", handicap: null },
    { id: "m5", name: "Nielsen",  emoji: "🎯", color: "#f77f00", handicap: null },
    { id: "m6", name: "Bogdan",   emoji: "💪", color: "#023e8a", handicap: null },
    { id: "m7", name: "Pete",     emoji: "😎", color: "#52b788", handicap: null },
    { id: "m8", name: "Hester",   emoji: "🏆", color: "#74c69d", handicap: null },
  ],
  rounds: [
    { id: "r1", date: "Mon Jun 15", course: "", teeTime: "", holes: 18, format: "Strokeplay", address: "", note: "", scores: {}, parScore: 72 },
    { id: "r2", date: "Tue Jun 16", course: "", teeTime: "", holes: 18, format: "Stableford", address: "", note: "", scores: {}, parScore: 72 },
    { id: "r3", date: "Wed Jun 17", course: "", teeTime: "", holes: 18, format: "Matchplay",  address: "", note: "", scores: {}, parScore: 72 },
    { id: "r4", date: "Thu Jun 18", course: "", teeTime: "", holes: 18, format: "Strokeplay", address: "", note: "", scores: {}, parScore: 72 },
    { id: "r5", date: "Fri Jun 19", course: "", teeTime: "", holes: 18, format: "Scramble",   address: "", note: "", scores: {}, parScore: 72 },
  ],
  stays: [],
  supplies: [
    { id: "s1", name: "Slabs of beer x3", cat: "🍺 Drinks", done: false },
    { id: "s2", name: "Whiskey bottle",   cat: "🍺 Drinks", done: false },
    { id: "s3", name: "Energy drinks",    cat: "🍺 Drinks", done: false },
    { id: "s4", name: "Snacks & chips",   cat: "🥪 Food",   done: false },
    { id: "s5", name: "Sunscreen SPF50",  cat: "🧴 Gear",   done: false },
    { id: "s6", name: "Spare tees & balls", cat: "🧴 Gear", done: false },
  ],
  expenses: [],
  bets: [],
  packingItems: [
    { id: "p1", name: "Golf clubs & bag",  assignedTo: "all", checkedBy: [] },
    { id: "p2", name: "Golf shoes",        assignedTo: "all", checkedBy: [] },
    { id: "p3", name: "Rain jacket",       assignedTo: "all", checkedBy: [] },
    { id: "p4", name: "Gloves x2",         assignedTo: "all", checkedBy: [] },
    { id: "p5", name: "Sunglasses",        assignedTo: "all", checkedBy: [] },
    { id: "p6", name: "Tees & ball markers", assignedTo: "all", checkedBy: [] },
  ],
  photos: [],
};

// ─────────────────────────────────────────────────────────────
// THEME — Light & Bright, fresh golf-course green & white
// ─────────────────────────────────────────────────────────────
const T = {
  bg:       "#f7f9f4",
  surface:  "#ffffff",
  border:   "#e2e8de",
  green:    "#2d6a4f",
  greenLight: "#d8f3dc",
  greenMid: "#52b788",
  accent:   "#e76f51",
  gold:     "#e9c46a",
  text:     "#1a2e1e",
  textMid:  "#4a6350",
  textFaint:"#8fab94",
  navy:     "#023e8a",
};

const S = {
  page: { padding: "16px 14px 110px", display: "flex", flexDirection: "column", gap: 14, background: T.bg, minHeight: "100vh" },
  card: { background: T.surface, border: `1px solid ${T.border}`, borderRadius: 16, padding: "14px 16px", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" },
  label: { fontSize: 10, fontWeight: 800, letterSpacing: 2.5, color: T.greenMid, textTransform: "uppercase", fontFamily: "'Outfit', sans-serif", marginBottom: 4 },
  btn: (col = T.green) => ({ background: col, border: "none", borderRadius: 10, color: "#fff", fontFamily: "'Outfit', sans-serif", fontWeight: 700, fontSize: 13, padding: "11px 18px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%" }),
  ghost: { background: "transparent", border: `1px solid ${T.border}`, borderRadius: 10, color: T.textMid, fontFamily: "'Outfit', sans-serif", fontSize: 12, padding: "8px 14px", cursor: "pointer", fontWeight: 600 },
  input: { background: "#f7faf7", border: `1px solid ${T.border}`, borderRadius: 9, color: T.text, fontFamily: "'Outfit', sans-serif", fontSize: 14, padding: "10px 12px", width: "100%", outline: "none" },
  tag: (col = T.green) => ({ display: "inline-block", background: col + "18", color: col, border: `1px solid ${col}33`, borderRadius: 20, fontSize: 11, fontFamily: "'Outfit', sans-serif", fontWeight: 700, padding: "2px 9px" }),
};

// ─────────────────────────────────────────────────────────────
// SHEET + FIELD
// ─────────────────────────────────────────────────────────────
function Sheet({ title, onClose, children }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", zIndex: 200, display: "flex", alignItems: "flex-end", justifyContent: "center", maxWidth: 430, margin: "0 auto" }} onClick={onClose}>
      <div style={{ background: "#fff", borderRadius: "24px 24px 0 0", padding: "22px 18px 50px", width: "100%", maxHeight: "92vh", overflowY: "auto", borderTop: `3px solid ${T.green}`, boxShadow: "0 -4px 30px rgba(0,0,0,0.12)" }} onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <div style={{ fontFamily: "'Fraunces', serif", fontSize: 22, color: T.text, fontWeight: 700 }}>{title}</div>
          <button style={{ background: T.greenLight, border: "none", color: T.green, fontSize: 18, cursor: "pointer", lineHeight: 1, width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center" }} onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 13 }}>
      <label style={{ color: T.textMid, fontSize: 11, fontFamily: "'Outfit',sans-serif", fontWeight: 700, letterSpacing: 0.8, display: "block", marginBottom: 5, textTransform: "uppercase" }}>{label}</label>
      {children}
    </div>
  );
}

function Avatar({ m, size = 40, border = false }) {
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: m.color, display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.44, flexShrink: 0, border: border ? `2.5px solid ${T.gold}` : `2px solid ${m.color}22`, boxShadow: "0 1px 4px rgba(0,0,0,0.1)" }}>{m.emoji}</div>
  );
}

// ─────────────────────────────────────────────────────────────
// TRIP SELECTOR
// ─────────────────────────────────────────────────────────────
function TripSelector({ onSelect }) {
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDates, setNewDates] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    return onSnapshot(collection(db, "trips"), snap => {
      setTrips(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
      setLoading(false);
    });
  }, []);

  const createTrip = async () => {
    if (!newName.trim()) return;
    setSaving(true);
    const ref = await addDoc(collection(db, "trips"), { ...SEED_TRIP, name: newName.trim(), dates: newDates.trim() || "Dates TBD", createdAt: Date.now() });
    setSaving(false); setShowNew(false);
    onSelect(ref.id);
  };

  return (
    <div style={{ fontFamily: "'Outfit',sans-serif", background: T.bg, minHeight: "100vh", maxWidth: 430, margin: "0 auto" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,700;0,900;1,700&family=Outfit:wght@400;500;600;700;800&display=swap'); *{box-sizing:border-box;margin:0;padding:0;} ::-webkit-scrollbar{width:0;} input,select{outline:none;-webkit-appearance:none;} select option{background:#fff;color:#1a2e1e;}`}</style>
      <div style={{ background: T.green, padding: "52px 18px 24px" }}>
        <div style={{ fontSize: 10, color: "rgba(255,255,255,0.6)", letterSpacing: 2.5, textTransform: "uppercase", marginBottom: 6 }}>⛳ Golf Trip Planner</div>
        <div style={{ fontFamily: "'Fraunces',serif", fontSize: 34, color: "#fff", lineHeight: 1.1, fontWeight: 900 }}>Your Trips</div>
        <div style={{ fontSize: 13, color: "rgba(255,255,255,0.65)", marginTop: 6 }}>Pick a trip or start a new one</div>
      </div>
      <div style={{ padding: "18px 14px 80px", display: "flex", flexDirection: "column", gap: 12 }}>
        <button style={S.btn()} onClick={() => setShowNew(true)}>+ Create New Trip</button>
        {loading && <div style={{ textAlign: "center", color: T.textFaint, padding: 40, fontFamily: "'Outfit',sans-serif" }}>Loading...</div>}
        {!loading && trips.length === 0 && <div style={{ ...S.card, textAlign: "center", color: T.textFaint, padding: 32 }}>No trips yet. Create your first! ☝️</div>}
        {trips.map(trip => (
          <div key={trip.id} style={{ ...S.card, cursor: "pointer", position: "relative" }} onClick={() => onSelect(trip.id)}>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 22, color: T.text, marginBottom: 4, fontWeight: 700 }}>{trip.name}</div>
            <div style={{ fontSize: 13, color: T.green, fontFamily: "'Outfit',sans-serif", fontWeight: 600, marginBottom: 8 }}>📅 {trip.dates}</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <span style={S.tag(T.green)}>{(trip.members||[]).length} players</span>
              <span style={S.tag(T.accent)}>{(trip.rounds||[]).length} rounds</span>
              <span style={S.tag(T.navy)}>{(trip.expenses||[]).length} expenses</span>
            </div>
            <div style={{ position: "absolute", right: 16, top: "50%", transform: "translateY(-50%)", color: T.border, fontSize: 28 }}>›</div>
          </div>
        ))}
      </div>
      {showNew && (
        <Sheet title="🆕 New Trip" onClose={() => setShowNew(false)}>
          <Field label="Trip Name"><input style={S.input} value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Ryder Cup 2026" autoFocus /></Field>
          <Field label="Dates"><input style={S.input} value={newDates} onChange={e => setNewDates(e.target.value)} placeholder="e.g. June 15–19, 2026" /></Field>
          <button style={{ ...S.btn(), marginTop: 8 }} onClick={createTrip} disabled={saving}>{saving ? "Creating..." : "Create Trip ⛳"}</button>
        </Sheet>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// ROOT
// ─────────────────────────────────────────────────────────────
export default function App() {
  const [tripId, setTripId] = useState(null);
  useEffect(() => { const h = window.location.hash.replace("#", ""); if (h) setTripId(h); }, []);
  const selectTrip = id => { setTripId(id); window.location.hash = id; };
  const goBack = () => { setTripId(null); window.location.hash = ""; };
  if (!tripId) return <TripSelector onSelect={selectTrip} />;
  return <TripView tripId={tripId} onBack={goBack} />;
}

// ─────────────────────────────────────────────────────────────
// TRIP VIEW
// ─────────────────────────────────────────────────────────────
function TripView({ tripId, onBack }) {
  const [trip, setTrip] = useState(null);
  const [tab, setTab] = useState("home");
  const [modal, setModal] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => onSnapshot(doc(db, "trips", tripId), snap => { if (snap.exists()) setTrip({ id: snap.id, ...snap.data() }); }), [tripId]);

  if (!trip) return <div style={{ background: T.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}><div style={{ color: T.green, fontFamily: "'Outfit',sans-serif", fontSize: 18, fontWeight: 700 }}>⛳ Loading...</div></div>;

  const upd = f => updateDoc(doc(db, "trips", tripId), f);
  const updArr = (k, v) => updateDoc(doc(db, "trips", tripId), { [k]: v });

  const members  = trip.members  || [];
  const rounds   = trip.rounds   || [];
  const stays    = trip.stays    || [];
  const supplies = trip.supplies || [];
  const expenses = trip.expenses || [];
  const bets     = trip.bets     || [];
  const packingItems = trip.packingItems || [];
  const photos   = trip.photos   || [];

  // Leaderboard — gross + net
  const board = members.map(m => {
    const played = rounds.filter(r => r.scores?.[m.id]);
    const totalGross = played.reduce((s, r) => s + Number(r.scores[m.id] || 0), 0);
    const hcp = Number(m.handicap) || 0;
    const totalNet = played.reduce((s, r) => s + Math.max(0, Number(r.scores[m.id] || 0) - hcp), 0);
    return { ...m, played: played.length, totalGross, totalNet };
  }).sort((a, b) => a.played === 0 && b.played === 0 ? 0 : a.played === 0 ? 1 : b.played === 0 ? -1 : a.totalGross - b.totalGross);

  const nextRound = rounds.find(r => !r.scores || Object.keys(r.scores).length === 0);
  const doneSupplies = supplies.filter(s => s.done).length;

  // Expenses settle-up
  const expenseSettlement = () => {
    const totals = {};
    members.forEach(m => totals[m.id] = 0);
    expenses.forEach(e => {
      const share = e.amount / (e.splitWith?.length || members.length);
      (e.splitWith || members.map(m => m.id)).forEach(mid => { totals[mid] = (totals[mid] || 0) - share; });
      totals[e.paidBy] = (totals[e.paidBy] || 0) + e.amount;
    });
    const debts = [];
    const pos = Object.entries(totals).filter(([,v]) => v > 0).sort((a,b) => b[1]-a[1]);
    const neg = Object.entries(totals).filter(([,v]) => v < 0).sort((a,b) => a[1]-b[1]);
    let pi = 0, ni = 0;
    const p = pos.map(([id,v]) => ({id, amt: v}));
    const n = neg.map(([id,v]) => ({id, amt: -v}));
    while (pi < p.length && ni < n.length) {
      const amt = Math.min(p[pi].amt, n[ni].amt);
      if (amt > 0.01) debts.push({ from: n[ni].id, to: p[pi].id, amt: Math.round(amt * 100) / 100 });
      p[pi].amt -= amt; n[ni].amt -= amt;
      if (p[pi].amt < 0.01) pi++;
      if (n[ni].amt < 0.01) ni++;
    }
    return debts;
  };

  const shareTrip = () => { navigator.clipboard?.writeText(window.location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }); };

  const TABS = [
    { id: "home",     icon: "🏠", label: "Home"     },
    { id: "schedule", icon: "📅", label: "Schedule" },
    { id: "scores",   icon: "🏆", label: "Scores"   },
    { id: "expenses", icon: "💰", label: "Money"    },
    { id: "more",     icon: "⚡", label: "More"     },
  ];

  // ── HOME ──
  const TabHome = () => (
    <div style={S.page}>
      <div style={{ background: `linear-gradient(135deg, ${T.green} 0%, #1b4332 100%)`, borderRadius: 20, padding: "20px 20px 18px", position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", top: -30, right: -30, width: 120, height: 120, borderRadius: "50%", background: "rgba(255,255,255,0.06)" }} />
        <div style={{ position: "absolute", bottom: -20, left: -20, width: 80, height: 80, borderRadius: "50%", background: "rgba(255,255,255,0.04)" }} />
        <div style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", letterSpacing: 2.5, textTransform: "uppercase", marginBottom: 4, fontFamily: "'Outfit',sans-serif" }}>⛳ Golf Trip</div>
        <div style={{ fontFamily: "'Fraunces',serif", fontSize: 32, color: "#fff", lineHeight: 1.1, fontWeight: 900 }}>{trip.name}</div>
        <div style={{ color: "rgba(255,255,255,0.75)", fontFamily: "'Outfit',sans-serif", fontSize: 13, fontWeight: 500, marginTop: 5 }}>📅 {trip.dates}</div>
        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          <button style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, color: "#fff", fontFamily: "'Outfit',sans-serif", fontSize: 11, fontWeight: 600, padding: "6px 12px", cursor: "pointer" }} onClick={() => setModal({ type: "editTrip" })}>✏️ Edit</button>
          <button style={{ background: copied ? "rgba(255,255,255,0.25)" : "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, color: "#fff", fontFamily: "'Outfit',sans-serif", fontSize: 11, fontWeight: 600, padding: "6px 12px", cursor: "pointer" }} onClick={shareTrip}>{copied ? "✓ Copied!" : "🔗 Share"}</button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
        {[
          { icon: "⛳", val: `${rounds.filter(r=>r.scores&&Object.keys(r.scores).length).length}/${rounds.length}`, lbl: "Rounds" },
          { icon: "👥", val: members.length, lbl: "Players" },
          { icon: "🛒", val: `${doneSupplies}/${supplies.length}`, lbl: "Supplies" },
          { icon: "💰", val: `$${expenses.reduce((s,e)=>s+Number(e.amount||0),0).toFixed(0)}`, lbl: "Spent" },
        ].map(s => (
          <div key={s.lbl} style={{ ...S.card, textAlign: "center", padding: "12px 4px" }}>
            <div style={{ fontSize: 20 }}>{s.icon}</div>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 22, color: T.green, lineHeight: 1, fontWeight: 700, marginTop: 2 }}>{s.val}</div>
            <div style={{ fontSize: 9, fontFamily: "'Outfit',sans-serif", color: T.textFaint, letterSpacing: 1, textTransform: "uppercase", marginTop: 2, fontWeight: 600 }}>{s.lbl}</div>
          </div>
        ))}
      </div>

      {nextRound && (
        <div>
          <div style={S.label}>⚡ Next Round</div>
          <div style={{ background: T.greenLight, border: `1px solid ${T.greenMid}44`, borderRadius: 16, padding: 16 }}>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 20, color: T.text, fontWeight: 700 }}>{nextRound.course || "Course TBD"}</div>
            <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 13, color: T.green, fontWeight: 600, marginTop: 4 }}>📅 {nextRound.date}{nextRound.teeTime ? ` · ⏰ ${nextRound.teeTime}` : ""}</div>
            {nextRound.note && <div style={{ fontSize: 12, color: T.textMid, fontFamily: "'Outfit',sans-serif", marginTop: 5, fontStyle: "italic" }}>💬 {nextRound.note}</div>}
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              {nextRound.address && <button style={S.btn(T.green)} onClick={() => mapsDir(nextRound.address)}>📍 Directions</button>}
              {nextRound.address && <button style={{ ...S.btn(T.navy), flex: "none", width: "auto", padding: "11px 14px" }} onClick={() => weatherUrl(nextRound.address)}>🌤️</button>}
              <button style={{ ...S.btn(T.accent), flex: "none", width: "auto", padding: "11px 14px" }} onClick={() => setModal({ type: "scores", payload: nextRound })}>⛳</button>
            </div>
          </div>
        </div>
      )}

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={S.label}>👥 The Squad</div>
          <button style={S.ghost} onClick={() => setModal({ type: "member" })}>+ Add</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {members.map(m => {
            const bm = board.find(b => b.id === m.id);
            const pos = board.findIndex(b => b.id === m.id);
            return (
              <div key={m.id} style={{ ...S.card, display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }} onClick={() => setModal({ type: "member", payload: m })}>
                <Avatar m={m} size={42} border={pos === 0 && bm?.played > 0} />
                <div>
                  <div style={{ fontFamily: "'Fraunces',serif", fontSize: 17, color: T.text, fontWeight: 700, lineHeight: 1 }}>{m.name}</div>
                  <div style={{ fontSize: 10, fontFamily: "'Outfit',sans-serif", color: T.textFaint, marginTop: 2, fontWeight: 500 }}>
                    {m.handicap != null ? `HCP ${m.handicap}` : "No HCP"}{bm?.played > 0 ? ` · #${pos+1}` : ""}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  // ── SCHEDULE ──
  const TabSchedule = () => {
    const [detail, setDetail] = useState(null);
    const [weather, setWeather] = useState(null);
    const [loadingWx, setLoadingWx] = useState(false);
    const fresh = detail ? rounds.find(r => r.id === detail.id) || detail : null;

    const loadWeather = async (addr) => {
      if (!addr) return;
      setLoadingWx(true);
      const wx = await fetchWeather(addr);
      setWeather(wx);
      setLoadingWx(false);
    };

    useEffect(() => { if (fresh?.address) loadWeather(fresh.address); }, [fresh?.id]);

    if (fresh) return (
      <div style={S.page}>
        <button style={{ ...S.ghost, width: "auto", alignSelf: "flex-start" }} onClick={() => setDetail(null)}>← Back</button>
        <div style={{ fontFamily: "'Fraunces',serif", fontSize: 26, color: T.text, fontWeight: 700, lineHeight: 1.1 }}>{fresh.course || "Course TBD"}</div>
        <div style={{ color: T.green, fontFamily: "'Outfit',sans-serif", fontSize: 13, fontWeight: 600 }}>{fresh.date}{fresh.teeTime ? ` · ⏰ ${fresh.teeTime}` : ""}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span style={S.tag(T.green)}>{fresh.format}</span>
          <span style={S.tag(T.navy)}>{fresh.holes} holes</span>
          <span style={S.tag(T.textMid)}>Par {fresh.parScore}</span>
          {fresh.scores && Object.keys(fresh.scores).length > 0 && <span style={S.tag(T.accent)}>✓ Played</span>}
        </div>
        {fresh.note && <div style={{ background: "#fffbf0", border: `1px solid ${T.gold}55`, borderRadius: 12, padding: "10px 14px" }}><div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 13, color: T.textMid, fontStyle: "italic" }}>💬 {fresh.note}</div></div>}

        {/* Weather widget */}
        {loadingWx && <div style={{ ...S.card, textAlign: "center", color: T.textFaint, fontFamily: "'Outfit',sans-serif", fontSize: 13 }}>🌤️ Loading weather...</div>}
        {weather && !loadingWx && (
          <div style={S.card}>
            <div style={S.label}>🌤️ Weather — {weather.name}</div>
            <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
              {(weather.daily.time || []).slice(0, 5).map((date, i) => (
                <div key={date} style={{ textAlign: "center", minWidth: 56, background: T.greenLight, borderRadius: 10, padding: "8px 6px" }}>
                  <div style={{ fontSize: 18 }}>{wmoIcon(weather.daily.weathercode[i])}</div>
                  <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 11, fontWeight: 700, color: T.green, marginTop: 2 }}>{weather.daily.temperature_2m_max[i]}°</div>
                  <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 10, color: T.textFaint }}>{weather.daily.temperature_2m_min[i]}°</div>
                  <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 9, color: T.navy, marginTop: 2 }}>💧{weather.daily.precipitation_probability_max[i]}%</div>
                  <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 9, color: T.textFaint, marginTop: 2 }}>{new Date(date).toLocaleDateString("en",{weekday:"short"})}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        {!weather && !loadingWx && fresh.address && (
          <div style={{ ...S.card, textAlign: "center" }}>
            <button style={{ ...S.btn(T.navy), width: "auto", margin: "0 auto" }} onClick={() => loadWeather(fresh.address)}>🌤️ Load Weather</button>
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          {fresh.address && <button style={S.btn(T.green)} onClick={() => mapsDir(fresh.address)}>📍 Directions</button>}
          <button style={{ ...S.btn(T.accent), flex: "none", width: "auto", padding: "11px 16px" }} onClick={() => setModal({ type: "scores", payload: fresh })}>⛳ Scores</button>
          <button style={{ ...S.ghost, flex: "none", padding: "11px 14px" }} onClick={() => setModal({ type: "round", payload: fresh })}>✏️</button>
        </div>

        {fresh.scores && Object.keys(fresh.scores).length > 0 && (
          <div>
            <div style={S.label}>Scores</div>
            {members.map(m => {
              const gross = fresh.scores[m.id];
              const net = gross && m.handicap != null ? gross - Number(m.handicap) : null;
              return (
                <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 0", borderBottom: `1px solid ${T.border}` }}>
                  <Avatar m={m} size={34} />
                  <span style={{ flex: 1, fontFamily: "'Outfit',sans-serif", fontSize: 15, color: T.text, fontWeight: 600 }}>{m.name}</span>
                  <div style={{ textAlign: "right" }}>
                    <span style={{ fontFamily: "'Fraunces',serif", fontSize: 26, color: gross ? T.green : T.border, fontWeight: 700 }}>{gross || "—"}</span>
                    {net != null && <div style={{ fontSize: 11, color: T.textFaint, fontFamily: "'Outfit',sans-serif" }}>net {net}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );

    return (
      <div style={S.page}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={S.label}>📅 Schedule</div>
          <button style={S.ghost} onClick={() => setModal({ type: "round" })}>+ Add</button>
        </div>
        {rounds.map((r, i) => (
          <div key={r.id}>
            <div style={{ ...S.card, cursor: "pointer" }} onClick={() => setDetail(r)}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 10, color: T.textFaint, letterSpacing: 1.5, fontWeight: 700, marginBottom: 3, textTransform: "uppercase" }}>{r.date}</div>
                  <div style={{ fontFamily: "'Fraunces',serif", fontSize: 19, color: T.text, fontWeight: 700 }}>{r.course || <span style={{ color: T.textFaint, fontStyle: "italic" }}>Course TBD — tap to edit</span>}</div>
                  <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 12, color: T.green, fontWeight: 600, marginTop: 4 }}>{r.teeTime ? `⏰ ${r.teeTime} · ` : ""}{r.format}</div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                  {r.scores && Object.keys(r.scores).length > 0 && <span style={S.tag(T.accent)}>✓</span>}
                  <span style={{ color: T.border, fontSize: 24 }}>›</span>
                </div>
              </div>
            </div>
            {i < rounds.length - 1 && r.address && rounds[i+1].address && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 10px" }}>
                <div style={{ flex: 1, height: 1, background: T.border }} />
                <button style={{ ...S.ghost, fontSize: 11, padding: "4px 12px", color: T.navy, borderColor: `${T.navy}33` }} onClick={() => mapsRoute(r.address, rounds[i+1].address)}>🗺 Route →</button>
                <div style={{ flex: 1, height: 1, background: T.border }} />
              </div>
            )}
          </div>
        ))}
        {rounds.length === 0 && <div style={{ ...S.card, textAlign: "center", color: T.textFaint, padding: 28 }}>No rounds yet. Add one! ☝️</div>}

        <div style={{ marginTop: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <div style={S.label}>🏨 Stays</div>
            <button style={S.ghost} onClick={() => setModal({ type: "stay" })}>+ Add</button>
          </div>
          {stays.length === 0 && <div style={{ ...S.card, textAlign: "center", color: T.textFaint, padding: 20, fontSize: 13, fontFamily: "'Outfit',sans-serif" }}>No stays added yet.</div>}
          {stays.map((s, i) => (
            <div key={s.id} style={{ marginBottom: 8 }}>
              <div style={{ ...S.card, cursor: "pointer" }} onClick={() => setModal({ type: "stay", payload: s })}>
                <div style={{ fontFamily: "'Fraunces',serif", fontSize: 18, color: T.text, fontWeight: 700 }}>{s.name}</div>
                <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 12, color: T.green, fontWeight: 600, marginTop: 3 }}>📅 {s.nights}</div>
                {s.address && <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 12, color: T.textFaint, marginTop: 2 }}>📍 {s.address}</div>}
                <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                  {s.checkIn && <span style={S.tag(T.green)}>In {s.checkIn}</span>}
                  {s.checkOut && <span style={S.tag(T.accent)}>Out {s.checkOut}</span>}
                  {s.address && <button style={{ ...S.ghost, fontSize: 11, padding: "3px 10px", marginLeft: "auto" }} onClick={e => { e.stopPropagation(); mapsDir(s.address); }}>📍 Map</button>}
                </div>
              </div>
              {i < stays.length - 1 && stays[i+1].address && s.address && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 10px" }}>
                  <div style={{ flex: 1, height: 1, background: T.border }} />
                  <button style={{ ...S.ghost, fontSize: 11, padding: "4px 12px", color: T.navy, borderColor: `${T.navy}33` }} onClick={() => mapsRoute(s.address, stays[i+1].address)}>🚗 Drive →</button>
                  <div style={{ flex: 1, height: 1, background: T.border }} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  // ── SCORES ──
  const TabScores = () => (
    <div style={S.page}>
      <div style={S.label}>🏆 Leaderboard</div>
      {board.map((m, i) => (
        <div key={m.id} style={{ ...S.card, display: "flex", alignItems: "center", gap: 12, background: i===0&&m.played>0 ? "#fffbea" : T.surface, border: i===0&&m.played>0 ? `1px solid ${T.gold}88` : `1px solid ${T.border}` }}>
          <div style={{ width: 30, textAlign: "center", fontFamily: "'Fraunces',serif", fontSize: 20, color: i===0&&m.played>0 ? T.gold : T.textFaint, fontWeight: 700 }}>{i===0&&m.played>0?"🏆":`${i+1}.`}</div>
          <Avatar m={m} size={42} border={i===0&&m.played>0} />
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 18, color: T.text, fontWeight: 700 }}>{m.name}</div>
            <div style={{ fontSize: 11, fontFamily: "'Outfit',sans-serif", color: T.textFaint, fontWeight: 500 }}>
              {m.handicap != null ? `HCP ${m.handicap} · ` : ""}{m.played} round{m.played!==1?"s":""}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 28, color: m.played>0?T.green:T.border, lineHeight: 1, fontWeight: 700 }}>{m.played>0?m.totalGross:"—"}</div>
            {m.played>0&&m.handicap!=null&&<div style={{ fontSize: 11, fontFamily: "'Outfit',sans-serif", color: T.textFaint }}>net {m.totalNet}</div>}
          </div>
        </div>
      ))}
      <div style={S.label}>Round by Round</div>
      <div style={{ ...S.card, overflowX: "auto", padding: "12px 8px" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr style={{ borderBottom: `1px solid ${T.border}` }}>
            <th style={{ textAlign: "left", padding: "5px 6px", fontSize: 10, color: T.textFaint, fontWeight: 700, fontFamily: "'Outfit',sans-serif", letterSpacing: 1, textTransform: "uppercase" }}>Course</th>
            {members.map(m=><th key={m.id} style={{ padding: "5px 6px", fontSize: 16, fontWeight: 400 }}>{m.emoji}</th>)}
            <th style={{ padding: "5px 6px" }}>✏️</th>
          </tr></thead>
          <tbody>{rounds.map(r=>(
            <tr key={r.id} style={{ borderBottom: `1px solid ${T.border}` }}>
              <td style={{ padding: "8px 6px", fontSize: 12, fontFamily: "'Outfit',sans-serif", color: T.textMid, lineHeight: 1.3, fontWeight: 500 }}>
                {(r.course||"TBD").split(" ").slice(0,2).join(" ")}<br/><span style={{ fontSize: 10, color: T.textFaint }}>{r.date}</span>
              </td>
              {members.map(m=><td key={m.id} style={{ padding: "8px 6px", textAlign: "center", fontFamily: "'Fraunces',serif", fontSize: 20, color: r.scores?.[m.id]?T.green:T.border, fontWeight: 700 }}>{r.scores?.[m.id]||"·"}</td>)}
              <td style={{ padding: "8px 6px", textAlign: "center" }}><button style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15 }} onClick={()=>setModal({type:"scores",payload:r})}>✏️</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );

  // ── EXPENSES ──
  const TabExpenses = () => {
    const debts = expenseSettlement();
    const totalSpent = expenses.reduce((s,e)=>s+Number(e.amount||0),0);
    return (
      <div style={S.page}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={S.label}>💰 Expenses</div>
          <button style={S.ghost} onClick={()=>setModal({type:"expense"})}>+ Add</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div style={{ ...S.card, textAlign: "center" }}>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 28, color: T.green, fontWeight: 700 }}>${totalSpent.toFixed(0)}</div>
            <div style={{ fontSize: 10, fontFamily: "'Outfit',sans-serif", color: T.textFaint, letterSpacing: 1, textTransform: "uppercase", fontWeight: 600 }}>Total Spent</div>
          </div>
          <div style={{ ...S.card, textAlign: "center" }}>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: 28, color: T.accent, fontWeight: 700 }}>${members.length ? (totalSpent/members.length).toFixed(0) : 0}</div>
            <div style={{ fontSize: 10, fontFamily: "'Outfit',sans-serif", color: T.textFaint, letterSpacing: 1, textTransform: "uppercase", fontWeight: 600 }}>Per Person</div>
          </div>
        </div>

        {debts.length > 0 && (
          <div>
            <div style={S.label}>💸 Settle Up</div>
            {debts.map((d,i) => {
              const from = members.find(m=>m.id===d.from);
              const to = members.find(m=>m.id===d.to);
              if (!from||!to) return null;
              return (
                <div key={i} style={{ ...S.card, display: "flex", alignItems: "center", gap: 10, background: "#fff8f0", border: `1px solid ${T.accent}33` }}>
                  <Avatar m={from} size={32} />
                  <div style={{ flex: 1, fontFamily: "'Outfit',sans-serif", fontSize: 13, color: T.text, fontWeight: 500 }}>
                    <span style={{ fontWeight: 700 }}>{from.name}</span> owes <span style={{ fontWeight: 700 }}>{to.name}</span>
                  </div>
                  <Avatar m={to} size={32} />
                  <div style={{ fontFamily: "'Fraunces',serif", fontSize: 20, color: T.accent, fontWeight: 700, marginLeft: 4 }}>${d.amt}</div>
                </div>
              );
            })}
          </div>
        )}

        <div style={S.label}>All Expenses</div>
        {expenses.length === 0 && <div style={{ ...S.card, textAlign: "center", color: T.textFaint, padding: 24, fontFamily: "'Outfit',sans-serif", fontSize: 13 }}>No expenses yet. Add one! 💰</div>}
        {expenses.map(e => {
          const payer = members.find(m=>m.id===e.paidBy);
          return (
            <div key={e.id} style={{ ...S.card, display: "flex", alignItems: "center", gap: 10 }}>
              {payer && <Avatar m={payer} size={36} />}
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 14, color: T.text, fontWeight: 600 }}>{e.description}</div>
                <div style={{ fontSize: 11, color: T.textFaint, fontFamily: "'Outfit',sans-serif", marginTop: 1 }}>Paid by {payer?.name} · {e.category}</div>
              </div>
              <div style={{ fontFamily: "'Fraunces',serif", fontSize: 20, color: T.green, fontWeight: 700 }}>${Number(e.amount).toFixed(0)}</div>
              <button onClick={()=>updArr("expenses",expenses.filter(x=>x.id!==e.id))} style={{ background: "none", border: "none", color: T.border, cursor: "pointer", fontSize: 18, lineHeight: 1 }}>×</button>
            </div>
          );
        })}
      </div>
    );
  };

  // ── MORE (Bets, Supplies, Packing, Photos) ──
  const TabMore = () => {
    const [section, setSection] = useState("bets");
    const sections = [
      { id: "bets",    label: "🎲 Bets"     },
      { id: "supplies",label: "🛒 Supplies"  },
      { id: "packing", label: "🎒 Packing"  },
      { id: "photos",  label: "📸 Memories" },
    ];
    return (
      <div style={S.page}>
        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 2 }}>
          {sections.map(s=>(
            <button key={s.id} onClick={()=>setSection(s.id)} style={{ background: section===s.id?T.green:"transparent", border: `1px solid ${section===s.id?T.green:T.border}`, borderRadius: 20, color: section===s.id?"#fff":T.textMid, fontFamily: "'Outfit',sans-serif", fontSize: 12, fontWeight: 700, padding: "7px 14px", cursor: "pointer", whiteSpace: "nowrap" }}>{s.label}</button>
          ))}
        </div>

        {/* BETS */}
        {section==="bets" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={S.label}>🎲 Side Bets</div>
              <button style={S.ghost} onClick={()=>setModal({type:"bet"})}>+ Add</button>
            </div>
            {bets.length===0 && <div style={{ ...S.card, textAlign: "center", color: T.textFaint, padding: 24, fontFamily: "'Outfit',sans-serif", fontSize: 13 }}>No bets yet. Add one and raise the stakes! 🎲</div>}
            {bets.map(b=>{
              const winner = b.winnerId ? members.find(m=>m.id===b.winnerId) : null;
              return (
                <div key={b.id} style={{ ...S.card, background: winner?"#fffbea":T.surface, border: `1px solid ${winner?T.gold+"88":T.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontFamily: "'Fraunces',serif", fontSize: 16, color: T.text, fontWeight: 700 }}>{b.description}</div>
                      <div style={{ fontSize: 11, color: T.textFaint, fontFamily: "'Outfit',sans-serif", marginTop: 2 }}>{b.type}{b.amount ? ` · $${b.amount}` : ""}{b.round ? ` · ${b.round}` : ""}</div>
                      {winner && <div style={{ fontSize: 12, color: T.gold, fontFamily: "'Outfit',sans-serif", fontWeight: 700, marginTop: 4 }}>🏆 Won by {winner.name}</div>}
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {!winner && <button style={{ ...S.ghost, fontSize: 11, padding: "4px 10px" }} onClick={()=>setModal({type:"betSettle",payload:b})}>Settle</button>}
                      <button onClick={()=>updArr("bets",bets.filter(x=>x.id!==b.id))} style={{ background: "none", border: "none", color: T.border, cursor: "pointer", fontSize: 18, lineHeight: 1 }}>×</button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* SUPPLIES */}
        {section==="supplies" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={S.label}>🛒 Supplies</div>
              <button style={S.ghost} onClick={()=>setModal({type:"supply"})}>+ Add</button>
            </div>
            <div style={S.card}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ fontFamily: "'Outfit',sans-serif", fontSize: 13, color: T.text, fontWeight: 600 }}>Got {doneSupplies} of {supplies.length}</span>
                <span style={{ fontFamily: "'Outfit',sans-serif", fontSize: 13, color: doneSupplies===supplies.length&&supplies.length>0?T.green:T.accent, fontWeight: 700 }}>{doneSupplies===supplies.length&&supplies.length>0?"All sorted! 🍺":`${supplies.length-doneSupplies} to go`}</span>
              </div>
              <div style={{ height: 8, background: T.greenLight, borderRadius: 4, overflow: "hidden" }}>
                <div style={{ height: "100%", background: `linear-gradient(90deg, ${T.green}, ${T.greenMid})`, borderRadius: 4, width: supplies.length?`${(doneSupplies/supplies.length)*100}%`:"0%", transition: "width 0.4s" }} />
              </div>
            </div>
            {[...new Set(supplies.map(s=>s.cat))].map(cat=>(
              <div key={cat}>
                <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 11, color: T.textFaint, letterSpacing: 1.5, textTransform: "uppercase", fontWeight: 700, marginBottom: 6 }}>{cat}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {supplies.filter(s=>s.cat===cat).map(item=>(
                    <div key={item.id} style={{ ...S.card, display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", opacity: item.done?0.45:1 }}>
                      <button onClick={()=>updArr("supplies",supplies.map(x=>x.id===item.id?{...x,done:!x.done}:x))} style={{ width: 24, height: 24, borderRadius: "50%", background: item.done?T.green:"transparent", border: `2px solid ${item.done?T.green:T.border}`, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "#fff", flexShrink: 0 }}>{item.done?"✓":""}</button>
                      <span style={{ flex: 1, fontFamily: "'Outfit',sans-serif", fontSize: 14, color: T.text, textDecoration: item.done?"line-through":"none" }}>{item.name}</span>
                      <button onClick={()=>updArr("supplies",supplies.filter(x=>x.id!==item.id))} style={{ background: "none", border: "none", color: T.border, cursor: "pointer", fontSize: 18, lineHeight: 1 }}>×</button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {supplies.length===0 && <div style={{ ...S.card, textAlign: "center", color: T.textFaint, padding: 24, fontFamily: "'Outfit',sans-serif", fontSize: 13 }}>Nothing on the list yet.</div>}
          </div>
        )}

        {/* PACKING */}
        {section==="packing" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={S.label}>🎒 Packing List</div>
              <button style={S.ghost} onClick={()=>setModal({type:"packItem"})}>+ Add</button>
            </div>
            <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 12, color: T.textFaint }}>Each player ticks their own items. Green = everyone packed it.</div>
            {packingItems.map(item=>{
              const checkedCount = (item.checkedBy||[]).length;
              const allDone = checkedCount >= members.length;
              return (
                <div key={item.id} style={{ ...S.card, background: allDone?"#f0faf4":T.surface, border: `1px solid ${allDone?T.greenMid+"44":T.border}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 14, color: T.text, fontWeight: 600 }}>{item.name}</div>
                    <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                      <span style={{ fontSize: 11, color: T.textFaint, fontFamily: "'Outfit',sans-serif" }}>{checkedCount}/{members.length}</span>
                      <button onClick={()=>updArr("packingItems",packingItems.filter(x=>x.id!==item.id))} style={{ background: "none", border: "none", color: T.border, cursor: "pointer", fontSize: 16, lineHeight: 1 }}>×</button>
                    </div>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {members.map(m=>{
                      const checked = (item.checkedBy||[]).includes(m.id);
                      return (
                        <button key={m.id} onClick={()=>{
                          const cur = item.checkedBy||[];
                          const next = checked?cur.filter(id=>id!==m.id):[...cur,m.id];
                          updArr("packingItems",packingItems.map(x=>x.id===item.id?{...x,checkedBy:next}:x));
                        }} style={{ display: "flex", alignItems: "center", gap: 4, background: checked?m.color+"22":"transparent", border: `1px solid ${checked?m.color:T.border}`, borderRadius: 20, padding: "3px 10px", cursor: "pointer", fontFamily: "'Outfit',sans-serif", fontSize: 11, color: checked?m.color:T.textFaint, fontWeight: checked?700:400 }}>
                          {m.emoji} {m.name} {checked?"✓":""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {packingItems.length===0 && <div style={{ ...S.card, textAlign: "center", color: T.textFaint, padding: 24, fontFamily: "'Outfit',sans-serif", fontSize: 13 }}>No items yet.</div>}
          </div>
        )}

        {/* PHOTOS */}
        {section==="photos" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={S.label}>📸 Memory Wall</div>
              <button style={S.ghost} onClick={()=>setModal({type:"photo"})}>+ Add</button>
            </div>
            {photos.length===0 && (
              <div style={{ ...S.card, textAlign: "center", padding: 36 }}>
                <div style={{ fontSize: 40, marginBottom: 10 }}>📸</div>
                <div style={{ fontFamily: "'Fraunces',serif", fontSize: 18, color: T.text, fontWeight: 700, marginBottom: 6 }}>No memories yet</div>
                <div style={{ fontFamily: "'Outfit',sans-serif", fontSize: 13, color: T.textFaint }}>Add photos, captions and moments from the trip</div>
              </div>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {photos.map(p=>(
                <div key={p.id} style={{ ...S.card, padding: 0, overflow: "hidden", position: "relative" }}>
                  {p.url && <img src={p.url} alt={p.caption||""} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", display: "block" }} onError={e=>e.target.style.display="none"} />}
                  {!p.url && <div style={{ background: T.greenLight, aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40 }}>📸</div>}
                  {p.caption && <div style={{ padding: "8px 10px", fontFamily: "'Outfit',sans-serif", fontSize: 12, color: T.textMid }}>{p.caption}</div>}
                  <button onClick={()=>updArr("photos",photos.filter(x=>x.id!==p.id))} style={{ position: "absolute", top: 6, right: 6, background: "rgba(0,0,0,0.5)", border: "none", color: "#fff", borderRadius: "50%", width: 24, height: 24, cursor: "pointer", fontSize: 14, lineHeight: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>×</button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ── MODALS ──
  const ModalEditTrip = () => {
    const [name, setName] = useState(trip.name);
    const [dates, setDates] = useState(trip.dates);
    return (
      <Sheet title="✏️ Edit Trip" onClose={()=>setModal(null)}>
        <Field label="Trip Name"><input style={S.input} value={name} onChange={e=>setName(e.target.value)} /></Field>
        <Field label="Dates"><input style={S.input} value={dates} onChange={e=>setDates(e.target.value)} /></Field>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button style={S.btn()} onClick={()=>{upd({name,dates});setModal(null);}}>Save</button>
          <button style={{ ...S.btn(T.accent), flex:"none", width:"auto", padding:"11px 18px" }} onClick={()=>{if(window.confirm("Delete this entire trip?")){deleteDoc(doc(db,"trips",tripId));onBack();}}}>🗑 Delete</button>
        </div>
      </Sheet>
    );
  };

  const ModalMember = ({ existing }) => {
    const [name, setName] = useState(existing?.name||"");
    const [emoji, setEmoji] = useState(existing?.emoji||"⛳");
    const [color, setColor] = useState(existing?.color||PLAYER_COLORS[0]);
    const [hcp, setHcp] = useState(existing?.handicap!=null?String(existing.handicap):"");
    const save = () => {
      if (!name.trim()) return;
      const entry = { id:existing?.id||uid(), name:name.trim(), emoji, color, handicap: hcp!==""?Number(hcp):null };
      updArr("members", existing?members.map(m=>m.id===existing.id?entry:m):[...members,entry]);
      setModal(null);
    };
    return (
      <Sheet title={existing?"✏️ Edit Player":"➕ Add Player"} onClose={()=>setModal(null)}>
        <Field label="Name"><input style={S.input} value={name} onChange={e=>setName(e.target.value)} placeholder="Player name" autoFocus /></Field>
        <Field label="Handicap (optional)"><input style={S.input} type="number" value={hcp} onChange={e=>setHcp(e.target.value)} placeholder="e.g. 12" /></Field>
        <Field label="Emoji">
          <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:2 }}>
            {PLAYER_EMOJIS.map(e=><button key={e} onClick={()=>setEmoji(e)} style={{ fontSize:22, background:emoji===e?T.greenLight:"transparent", border:emoji===e?`2px solid ${T.green}`:"2px solid transparent", borderRadius:10, padding:"5px 7px", cursor:"pointer" }}>{e}</button>)}
          </div>
        </Field>
        <Field label="Colour">
          <div style={{ display:"flex", gap:10, flexWrap:"wrap", marginTop:2 }}>
            {PLAYER_COLORS.map(c=><button key={c} onClick={()=>setColor(c)} style={{ width:34, height:34, borderRadius:"50%", background:c, border:color===c?`3px solid ${T.text}`:"3px solid transparent", cursor:"pointer" }} />)}
          </div>
        </Field>
        <div style={{ display:"flex", gap:8, marginTop:8 }}>
          <button style={S.btn()} onClick={save}>Save</button>
          {existing&&<button style={{ ...S.btn(T.accent), flex:"none", width:"auto", padding:"11px 18px" }} onClick={()=>{updArr("members",members.filter(m=>m.id!==existing.id));setModal(null);}}>🗑 Remove</button>}
        </div>
      </Sheet>
    );
  };

  const ModalRound = ({ existing }) => {
    const blank = { date:"",course:"",teeTime:"",holes:18,format:"Strokeplay",address:"",note:"",scores:{},parScore:72 };
    const [r, setR] = useState(existing?{...existing}:blank);
    const save = () => {
      if (!r.date&&!r.course) return;
      const entry = {...r,id:r.id||uid()};
      updArr("rounds",existing?rounds.map(x=>x.id===existing.id?entry:x):[...rounds,entry]);
      setModal(null);
    };
    return (
      <Sheet title={existing?"✏️ Edit Round":"➕ Add Round"} onClose={()=>setModal(null)}>
        {[["Date","date","e.g. Mon Jun 15"],["Course Name","course","Name of course"],["Tee Time","teeTime","e.g. 8:30 AM"],["Address (for maps & weather)","address","Full address"]].map(([lbl,key,ph])=>(
          <Field key={key} label={lbl}><input style={S.input} value={r[key]} onChange={e=>setR({...r,[key]:e.target.value})} placeholder={ph} /></Field>
        ))}
        <Field label="Format"><select style={S.input} value={r.format} onChange={e=>setR({...r,format:e.target.value})}>{FORMATS.map(f=><option key={f} value={f}>{f}</option>)}</select></Field>
        <Field label="Par Score"><input style={S.input} type="number" value={r.parScore} onChange={e=>setR({...r,parScore:Number(e.target.value)})} /></Field>
        <Field label="Note for the crew"><input style={S.input} value={r.note} onChange={e=>setR({...r,note:e.target.value})} placeholder="Tips, banter..." /></Field>
        <div style={{ display:"flex", gap:8, marginTop:8 }}>
          <button style={S.btn()} onClick={save}>Save</button>
          {existing&&<button style={{ ...S.btn(T.accent), flex:"none", width:"auto", padding:"11px 18px" }} onClick={()=>{updArr("rounds",rounds.filter(x=>x.id!==existing.id));setModal(null);}}>🗑</button>}
        </div>
      </Sheet>
    );
  };

  const ModalScores = ({ round }) => {
    const [scores, setScores] = useState({...(round.scores||{})});
    const save = () => {
      const clean = {};
      Object.entries(scores).forEach(([k,v])=>{if(v)clean[k]=Number(v);});
      updArr("rounds",rounds.map(r=>r.id===round.id?{...r,scores:clean}:r));
      setModal(null);
    };
    return (
      <Sheet title={`⛳ Scores — ${(round.course||"Round").split(" ").slice(0,3).join(" ")}`} onClose={()=>setModal(null)}>
        <div style={{ color:T.textFaint, fontSize:12, fontFamily:"'Outfit',sans-serif", marginBottom:16 }}>{round.date} · {round.format} · Par {round.parScore}</div>
        {members.map(m=>{
          const gross = scores[m.id]||"";
          const net = gross&&m.handicap!=null?Number(gross)-Number(m.handicap):null;
          return (
            <div key={m.id} style={{ display:"flex", alignItems:"center", gap:12, marginBottom:14 }}>
              <Avatar m={m} size={38} />
              <div style={{ flex:1 }}>
                <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:15, color:T.text, fontWeight:600 }}>{m.name}</div>
                {m.handicap!=null&&<div style={{ fontSize:10, color:T.textFaint, fontFamily:"'Outfit',sans-serif" }}>HCP {m.handicap}{net!=null&&gross?` · net ${net}`:"" }</div>}
              </div>
              <input type="number" style={{ ...S.input, width:72, textAlign:"center", fontSize:18, fontWeight:700 }} value={gross} onChange={e=>setScores({...scores,[m.id]:e.target.value})} placeholder="—" />
            </div>
          );
        })}
        <button style={{ ...S.btn(), marginTop:6 }} onClick={save}>Save Scores 🍺</button>
      </Sheet>
    );
  };

  const ModalStay = ({ existing }) => {
    const blank = { name:"",nights:"",address:"",checkIn:"",checkOut:"",phone:"",confirm:"" };
    const [s, setS] = useState(existing?{...existing}:blank);
    const save = () => {
      if (!s.name.trim()) return;
      const entry = {...s,id:s.id||uid()};
      updArr("stays",existing?stays.map(x=>x.id===existing.id?entry:x):[...stays,entry]);
      setModal(null);
    };
    return (
      <Sheet title={existing?"✏️ Edit Stay":"➕ Add Stay"} onClose={()=>setModal(null)}>
        {[["Hotel / Place","name","e.g. The Grand Hotel"],["Nights","nights","e.g. Jun 15–17"],["Address","address","Full address"],["Check In","checkIn","e.g. 3:00 PM"],["Check Out","checkOut","e.g. 11:00 AM"],["Phone","phone","+1 ..."],["Confirmation #","confirm","ABC-12345"]].map(([lbl,key,ph])=>(
          <Field key={key} label={lbl}><input style={S.input} value={s[key]} onChange={e=>setS({...s,[key]:e.target.value})} placeholder={ph} /></Field>
        ))}
        <div style={{ display:"flex", gap:8, marginTop:8 }}>
          <button style={S.btn()} onClick={save}>Save</button>
          {existing&&<button style={{ ...S.btn(T.accent), flex:"none", width:"auto", padding:"11px 18px" }} onClick={()=>{updArr("stays",stays.filter(x=>x.id!==existing.id));setModal(null);}}>🗑</button>}
        </div>
      </Sheet>
    );
  };

  const ModalExpense = () => {
    const [desc, setDesc] = useState("");
    const [amount, setAmount] = useState("");
    const [paidBy, setPaidBy] = useState(members[0]?.id||"");
    const [category, setCategory] = useState("🍺 Drinks");
    const [splitWith, setSplitWith] = useState(members.map(m=>m.id));
    const cats = ["🍺 Drinks","🥪 Food","🏌️ Golf","🏨 Accommodation","🚗 Transport","🎲 Bets","🎒 Other"];
    return (
      <Sheet title="💰 Add Expense" onClose={()=>setModal(null)}>
        <Field label="Description"><input style={S.input} value={desc} onChange={e=>setDesc(e.target.value)} placeholder="What was it for?" autoFocus /></Field>
        <Field label="Amount ($)"><input style={S.input} type="number" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0.00" /></Field>
        <Field label="Paid By">
          <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:2 }}>
            {members.map(m=><button key={m.id} onClick={()=>setPaidBy(m.id)} style={{ display:"flex", alignItems:"center", gap:6, background:paidBy===m.id?m.color+"22":"transparent", border:`1px solid ${paidBy===m.id?m.color:T.border}`, borderRadius:20, padding:"5px 12px", cursor:"pointer", fontFamily:"'Outfit',sans-serif", fontSize:12, color:paidBy===m.id?m.color:T.textMid, fontWeight:600 }}>{m.emoji} {m.name}</button>)}
          </div>
        </Field>
        <Field label="Split With">
          <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:2 }}>
            {members.map(m=>{
              const inc=splitWith.includes(m.id);
              return <button key={m.id} onClick={()=>setSplitWith(inc?splitWith.filter(id=>id!==m.id):[...splitWith,m.id])} style={{ display:"flex", alignItems:"center", gap:6, background:inc?m.color+"22":"transparent", border:`1px solid ${inc?m.color:T.border}`, borderRadius:20, padding:"5px 12px", cursor:"pointer", fontFamily:"'Outfit',sans-serif", fontSize:12, color:inc?m.color:T.textFaint, fontWeight:inc?600:400 }}>{m.emoji} {m.name}</button>;
            })}
          </div>
        </Field>
        <Field label="Category">
          <select style={S.input} value={category} onChange={e=>setCategory(e.target.value)}>{cats.map(c=><option key={c} value={c}>{c}</option>)}</select>
        </Field>
        <button style={{ ...S.btn(), marginTop:8 }} onClick={()=>{
          if (!desc.trim()||!amount) return;
          updArr("expenses",[...expenses,{id:uid(),description:desc.trim(),amount:Number(amount),paidBy,splitWith,category,date:new Date().toLocaleDateString()}]);
          setModal(null);
        }}>Add Expense 💰</button>
      </Sheet>
    );
  };

  const ModalBet = () => {
    const [desc, setDesc] = useState("");
    const [type, setType] = useState("Closest to Pin");
    const [amount, setAmount] = useState("");
    const [roundRef, setRoundRef] = useState("");
    return (
      <Sheet title="🎲 Add Bet" onClose={()=>setModal(null)}>
        <Field label="Bet Description"><input style={S.input} value={desc} onChange={e=>setDesc(e.target.value)} placeholder="e.g. Closest to pin on hole 7" autoFocus /></Field>
        <Field label="Type"><select style={S.input} value={type} onChange={e=>setType(e.target.value)}>{BET_TYPES.map(t=><option key={t} value={t}>{t}</option>)}</select></Field>
        <Field label="Amount ($) — optional"><input style={S.input} type="number" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="0" /></Field>
        <Field label="Round — optional"><input style={S.input} value={roundRef} onChange={e=>setRoundRef(e.target.value)} placeholder="e.g. Mon Jun 15" /></Field>
        <button style={{ ...S.btn(), marginTop:8 }} onClick={()=>{
          if (!desc.trim()) return;
          updArr("bets",[...bets,{id:uid(),description:desc.trim(),type,amount:Number(amount)||null,round:roundRef,winnerId:null}]);
          setModal(null);
        }}>Add Bet 🎲</button>
      </Sheet>
    );
  };

  const ModalBetSettle = ({ bet }) => {
    const [winnerId, setWinnerId] = useState("");
    return (
      <Sheet title="🏆 Settle Bet" onClose={()=>setModal(null)}>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:18, color:T.text, fontWeight:700, marginBottom:4 }}>{bet.description}</div>
        <div style={{ fontFamily:"'Outfit',sans-serif", fontSize:12, color:T.textFaint, marginBottom:16 }}>{bet.type}{bet.amount?` · $${bet.amount}`:""}</div>
        <Field label="Who won?">
          <div style={{ display:"flex", flexDirection:"column", gap:8, marginTop:2 }}>
            {members.map(m=>(
              <button key={m.id} onClick={()=>setWinnerId(m.id)} style={{ display:"flex", alignItems:"center", gap:10, background:winnerId===m.id?T.greenLight:"transparent", border:`1px solid ${winnerId===m.id?T.green:T.border}`, borderRadius:12, padding:"10px 14px", cursor:"pointer" }}>
                <Avatar m={m} size={32} />
                <span style={{ fontFamily:"'Outfit',sans-serif", fontSize:15, color:T.text, fontWeight:600 }}>{m.name}</span>
                {winnerId===m.id&&<span style={{ marginLeft:"auto", color:T.green, fontSize:18 }}>✓</span>}
              </button>
            ))}
          </div>
        </Field>
        <button style={{ ...S.btn(), marginTop:8 }} onClick={()=>{
          if (!winnerId) return;
          updArr("bets",bets.map(b=>b.id===bet.id?{...b,winnerId}:b));
          setModal(null);
        }}>Confirm Winner 🏆</button>
      </Sheet>
    );
  };

  const ModalSupply = () => {
    const [name, setName] = useState("");
    const [cat, setCat] = useState("🍺 Drinks");
    return (
      <Sheet title="➕ Add Supply" onClose={()=>setModal(null)}>
        <Field label="Item"><input style={S.input} value={name} onChange={e=>setName(e.target.value)} placeholder="What do we need?" autoFocus /></Field>
        <Field label="Category">
          <div style={{ display:"flex", flexWrap:"wrap", gap:8, marginTop:2 }}>
            {SUPPLY_CATS.map(c=><button key={c} onClick={()=>setCat(c)} style={{ background:cat===c?T.greenLight:"transparent", border:`1px solid ${cat===c?T.green:T.border}`, borderRadius:8, color:cat===c?T.green:T.textFaint, fontFamily:"'Outfit',sans-serif", fontSize:12, fontWeight:cat===c?700:400, padding:"7px 12px", cursor:"pointer" }}>{c}</button>)}
          </div>
        </Field>
        <button style={{ ...S.btn(), marginTop:8 }} onClick={()=>{
          if (!name.trim()) return;
          updArr("supplies",[...supplies,{id:uid(),name:name.trim(),cat,done:false}]);
          setModal(null);
        }}>Add to List 🛒</button>
      </Sheet>
    );
  };

  const ModalPackItem = () => {
    const [name, setName] = useState("");
    return (
      <Sheet title="➕ Add Packing Item" onClose={()=>setModal(null)}>
        <Field label="Item"><input style={S.input} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Golf shoes" autoFocus /></Field>
        <button style={{ ...S.btn(), marginTop:8 }} onClick={()=>{
          if (!name.trim()) return;
          updArr("packingItems",[...packingItems,{id:uid(),name:name.trim(),assignedTo:"all",checkedBy:[]}]);
          setModal(null);
        }}>Add Item 🎒</button>
      </Sheet>
    );
  };

  const ModalPhoto = () => {
    const [url, setUrl] = useState("");
    const [caption, setCaption] = useState("");
    return (
      <Sheet title="📸 Add Memory" onClose={()=>setModal(null)}>
        <Field label="Image URL (paste a link to a photo)"><input style={S.input} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://..." /></Field>
        {url&&<img src={url} alt="preview" style={{ width:"100%", borderRadius:12, marginBottom:12, maxHeight:200, objectFit:"cover" }} onError={e=>e.target.style.display="none"} />}
        <Field label="Caption (optional)"><input style={S.input} value={caption} onChange={e=>setCaption(e.target.value)} placeholder="What happened here?" /></Field>
        <button style={{ ...S.btn(), marginTop:8 }} onClick={()=>{
          updArr("photos",[...photos,{id:uid(),url,caption,date:new Date().toLocaleDateString()}]);
          setModal(null);
        }}>Add Memory 📸</button>
      </Sheet>
    );
  };

  return (
    <div style={{ fontFamily:"'Outfit',sans-serif", background:T.bg, minHeight:"100vh", maxWidth:430, margin:"0 auto" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Fraunces:wght@700;900&family=Outfit:wght@400;500;600;700;800&display=swap'); *{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent;} ::-webkit-scrollbar{width:0;height:0;} input,select{outline:none;-webkit-appearance:none;} select option{background:#fff;color:#1a2e1e;}`}</style>

      {/* Top bar */}
      <div style={{ background:"#fff", borderBottom:`1px solid ${T.border}`, padding:"46px 16px 12px", position:"sticky", top:0, zIndex:50, boxShadow:"0 1px 8px rgba(0,0,0,0.06)" }}>
        <button style={{ ...S.ghost, fontSize:11, padding:"4px 10px", marginBottom:8, display:"inline-flex" }} onClick={onBack}>← All Trips</button>
        <div style={{ fontSize:10, color:T.textFaint, letterSpacing:2.5, textTransform:"uppercase", fontWeight:700 }}>⛳ Golf Trip Planner</div>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:22, color:T.green, lineHeight:1.1, fontWeight:900, marginTop:2 }}>{trip.name}</div>
      </div>

      {/* Content */}
      {tab==="home"     && <TabHome />}
      {tab==="schedule" && <TabSchedule />}
      {tab==="scores"   && <TabScores />}
      {tab==="expenses" && <TabExpenses />}
      {tab==="more"     && <TabMore />}

      {/* Bottom nav */}
      <div style={{ position:"fixed", bottom:0, left:"50%", transform:"translateX(-50%)", width:"100%", maxWidth:430, background:"#fff", borderTop:`1px solid ${T.border}`, display:"flex", paddingBottom:22, zIndex:100, boxShadow:"0 -2px 12px rgba(0,0,0,0.07)" }}>
        {TABS.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id)} style={{ flex:1, background:"none", border:"none", cursor:"pointer", padding:"10px 0 2px", display:"flex", flexDirection:"column", alignItems:"center", gap:3 }}>
            <span style={{ fontSize:20, filter:tab===t.id?"none":"grayscale(1) opacity(0.4)", transition:"filter 0.2s" }}>{t.icon}</span>
            <span style={{ fontSize:9, fontFamily:"'Outfit',sans-serif", letterSpacing:0.5, textTransform:"uppercase", color:tab===t.id?T.green:T.textFaint, fontWeight:700 }}>{t.label}</span>
            {tab===t.id&&<div style={{ width:4, height:4, borderRadius:"50%", background:T.green, marginTop:1 }} />}
          </button>
        ))}
      </div>

      {/* Modals */}
      {modal?.type==="editTrip"   && <ModalEditTrip />}
      {modal?.type==="member"     && <ModalMember existing={modal.payload} />}
      {modal?.type==="round"      && <ModalRound existing={modal.payload} />}
      {modal?.type==="scores"     && <ModalScores round={modal.payload} />}
      {modal?.type==="stay"       && <ModalStay existing={modal.payload} />}
      {modal?.type==="expense"    && <ModalExpense />}
      {modal?.type==="bet"        && <ModalBet />}
      {modal?.type==="betSettle"  && <ModalBetSettle bet={modal.payload} />}
      {modal?.type==="supply"     && <ModalSupply />}
      {modal?.type==="packItem"   && <ModalPackItem />}
      {modal?.type==="photo"      && <ModalPhoto />}
    </div>
  );
}
