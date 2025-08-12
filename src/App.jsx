
import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link2, Clipboard, Share2, RefreshCcw, ExternalLink } from "lucide-react";

function toPubHtml(url) {
  try {
    if (!url) return "";
    if (url.includes("/d/e/")) {
      const base = url.split("/d/e/")[0] + "/d/e/" + url.split("/d/e/")[1].split("/")[0];
      return base + "/pubhtml";
    }
    if (url.includes("/d/")) {
      const id = url.split("/d/")[1].split("/")[0];
      return "https://docs.google.com/spreadsheets/d/" + id + "/pubhtml";
    }
    return url;
  } catch { return url; }
}

function buildCsvUrlFromPubHtml(pubHtmlUrl, gid) {
  if (pubHtmlUrl.includes("/d/e/")) {
    const base = pubHtmlUrl.split("/pubhtml")[0];
    return `${base}/pub?gid=${gid}&single=true&output=csv`;
  } else if (pubHtmlUrl.includes("/d/")) {
    const base = pubHtmlUrl.split("/pubhtml")[0];
    return `${base}/pub?gid=${gid}&single=true&output=csv`;
  }
  return pubHtmlUrl;
}

export default function App() {
  const [sheetUrl, setSheetUrl] = useState(() => localStorage.getItem("pv_sheet_url") || "");
  const [pubHtmlUrl, setPubHtmlUrl] = useState("");
  const [tabs, setTabs] = useState([]);
  const [selectedGid, setSelectedGid] = useState("");
  const [rows, setRows] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [categoryCol, setCategoryCol] = useState("");
  const [promptCol, setPromptCol] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const listRef = useRef(null);
  useEffect(() => { localStorage.setItem("pv_sheet_url", sheetUrl); }, [sheetUrl]);

  async function fetchTabs() {
    setError(""); setTabs([]); setSelectedGid(""); setRows([]); setHeaders([]);
    const pub = toPubHtml(sheetUrl.trim());
    setPubHtmlUrl(pub);
    if (!pub) return;
    setLoading(true);
    try {
      const res = await fetch(pub, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const items = new Map();
      const regex1 = /gid=(\\d+)[^>]*?>\\s*<span[^>]*class="sheet-button-name"[^>]*>([^<]+)<\\/span>/gi;
      const regex2 = /data-gid="(\\d+)".*?>([^<]+)<\\/a>/gi;
      let m;
      while ((m = regex1.exec(html)) !== null) { items.set(m[1], m[2].trim()); }
      while ((m = regex2.exec(html)) !== null) { if (!items.has(m[1])) items.set(m[1], m[2].trim()); }
      const tabsArr = Array.from(items.entries()).map(([gid,name]) => ({ gid, name }));
      setTabs(tabsArr);
      if (tabsArr.length) { setSelectedGid(tabsArr[0].gid); await fetchCsvForGid(tabsArr[0].gid, pub); }
    } catch(e) {
      console.error(e);
      setError("Kunne ikke hente faner. Tjek at arket er publiceret som webside (File → Publish to the web).");
    } finally { setLoading(false); }
  }

  async function fetchCsvForGid(gid, pub) {
    setLoading(true); setError(""); setCategory(""); setRows([]); setHeaders([]);
    try {
      const url = buildCsvUrlFromPubHtml(pub || pubHtmlUrl, gid);
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const { data, headers } = parseCSV(text);
      setRows(data); setHeaders(headers);
      const hA = headers[0] || "";
      const hB = headers[1] || "";
      setCategoryCol(hA);
      setPromptCol(hB);
      setTimeout(() => listRef.current?.scrollTo({ top: 0, behavior: "smooth" }), 50);
    } catch(e) {
      console.error(e);
      setError("Kunne ikke hente CSV for fanen.");
    } finally { setLoading(false); }
  }

  const categories = useMemo(() => {
    const set = new Set();
    rows.forEach(r => { const v = (r[categoryCol] ?? "").toString().trim(); if (v) set.add(v); });
    return Array.from(set).sort();
  }, [rows, categoryCol]);

  const prompts = useMemo(() => {
    return rows
      .filter(r => !category || (r[categoryCol] ?? "").toString().trim() === category)
      .map(r => ({
        title: (r[categoryCol] ?? "").toString().trim(),
        prompt: (r[promptCol] ?? "").toString(),
      }))
      .filter(p => p.prompt.trim().length > 0);
  }, [rows, category, categoryCol, promptCol]);

  function copyText(txt) { navigator.clipboard?.writeText(txt).catch(() => {}); }
  async function shareText(txt, title) {
    try { if (navigator.share) await navigator.share({ title: title || "Prompt", text: txt }); else { copyText(txt); alert("Kopieret til udklipsholder."); } }
    catch {}
  }
  function openChatGPT() { window.open("https://chat.openai.com/", "_blank"); }

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div className="max-w-xl mx-auto p-4 sm:p-6">
        <header className="mb-4 flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Prompt Vault v3</h1>
          <button onClick={openChatGPT} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 text-white">
            <ExternalLink className="w-4 h-4" /> Åbn ChatGPT
          </button>
        </header>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 sm:p-4 mb-4">
          <div className="flex items-center gap-2 mb-2">
            <Link2 className="w-4 h-4 text-slate-500" />
            <p className="text-sm text-slate-600">Indsæt link til dit Google Sheet (almindeligt eller publiceret)</p>
          </div>
          <div className="flex gap-2">
            <input value={sheetUrl} onChange={e => setSheetUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/.../edit" className="flex-1 rounded-xl border border-slate-300 px-3 py-2" />
            <button onClick={fetchTabs} disabled={!sheetUrl || loading} className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50">
              <RefreshCcw className={ "w-4 h-4 " + (loading ? "animate-spin" : "") } /> Hent faner
            </button>
          </div>
          {error && <p className="text-sm text-red-600 mt-2">{error}</p>}

          {tabs.length > 0 && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="text-sm text-slate-700">
                <span className="block mb-1">Fane</span>
                <select value={selectedGid} onChange={e => { setSelectedGid(e.target.value); fetchCsvForGid(e.target.value); }} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                  {tabs.map(t => <option key={t.gid} value={t.gid}>{t.name || ("GID " + t.gid)}</option>)}
                </select>
              </label>
              <label className="text-sm text-slate-700">
                <span className="block mb-1">Kategori-kolonne</span>
                <select value={categoryCol} onChange={e => setCategoryCol(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                  {headers.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
              <label className="text-sm text-slate-700">
                <span className="block mb-1">Prompt-kolonne</span>
                <select value={promptCol} onChange={e => setPromptCol(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                  {headers.map(h => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
            </div>
          )}

          {Array.from(new Set(rows.map(r => (r[categoryCol] ?? '').toString().trim()).filter(Boolean))).length > 0 && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="text-sm text-slate-700">
                <span className="block mb-1">Vælg kategori</span>
                <select value={category} onChange={e => setCategory(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white">
                  <option value="">(Alle)</option>
                  {Array.from(new Set(rows.map(r => (r[categoryCol] ?? '').toString().trim()).filter(Boolean))).sort().map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
          )}
        </div>

        <div ref={listRef} className="overflow-y-auto max-h-[70vh] pr-1">
          <ul className="space-y-3">
            <AnimatePresence>
              {prompts.map((p, idx) => (
                <motion.li key={idx} layout initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}}>
                  <article className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm">
                    <header className="mb-1 flex items-center justify-between gap-2">
                      <h2 className="font-medium leading-tight">{p.title || "(uden titel)"}</h2>
                      <div className="flex items-center gap-1">
                        <button onClick={() => copyText(p.prompt)} className="px-2 py-1.5 rounded-lg border border-slate-200 text-sm hover:bg-slate-50" title="Kopiér">
                          <Clipboard className="w-4 h-4" />
                        </button>
                        <button onClick={() => shareText(p.prompt, p.title)} className="px-2 py-1.5 rounded-lg border border-slate-200 text-sm hover:bg-slate-50" title="Del">
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>
                    </header>
                    <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800">{p.prompt}</p>
                  </article>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {prompts.length === 0 && <div className="text-center text-slate-500 py-12">Ingen matches – vælg evt. en anden kategori eller fane.</div>}
        </div>

        <footer className="mt-6 text-center text-xs text-slate-500">
          <p>Data hentes direkte fra dit Google Sheet (publiceret) og gemmes ikke på en server. Cachet lokalt på enheden.</p>
        </footer>
      </div>
    </div>
  );
}

function parseCSV(text) {
  const rows = [];
  let i = 0, field = "", row = [], inQuotes = false;
  const pushField = () => { row.push(field); field = ""; };
  const pushRow   = () => { rows.push(row); row = []; };
  while (i < text.length) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') { if (text[i+1] === '"') { field += '"'; i++; } else { inQuotes = false; } }
      else { field += ch; }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") pushField();
      else if (ch === "\\n") { pushField(); pushRow(); }
      else if (ch === "\\r") { }
      else field += ch;
    }
    i++;
  }
  if (field.length || row.length) { pushField(); pushRow(); }
  while (rows.length && rows[rows.length-1].every(c => (c||"").trim() === "")) rows.pop();
  if (!rows.length) return { headers: [], data: [] };
  let headerIdx = 0;
  for (let r = 0; r < Math.min(10, rows.length); r++) {
    const nonEmpty = rows[r].filter(c => (c||"").trim() !== "").length;
    if (nonEmpty >= 2) { headerIdx = r; break; }
  }
  let headers = rows[headerIdx].map(h => (h||"").trim());
  const dataRows = rows.slice(headerIdx + 1);
  const seen = new Map();
  headers = headers.map((h, idx) => {
    const base = h || `col_${idx}`;
    const key = base.toLowerCase() || `col_${idx}`;
    const count = seen.get(key) || 0;
    seen.set(key, count + 1);
    return count ? `${base}_${count+1}` : base;
  });
  const data = dataRows.map(r => Object.fromEntries(headers.map((h, idx) => [h, r[idx] ?? ""])));
  return { headers, data };
}
