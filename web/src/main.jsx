import React, {useState, useEffect, useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {getJSON, streamChat} from './api';
import {modes, labels, franchises, franchiseHits, answerCheck} from './evaluation';
import './styles.css';

function Source({source}) {
  return <div className="source"><strong>{source.url ? <a href={source.url} target="_blank" rel="noreferrer">[{source.id}] {source.title}</a> : source.title}</strong><small>MyAnimeList catalog record</small><details><summary>Read retrieved excerpt</summary><p>{source.text}</p></details></div>;
}
function AnswerText({text, records}) {
  return <p className="answer">{text.split(/(\[\d+\]|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const source = records.find(r => `[${r.id}]` === part);
    return source?.url ? <a key={i} href={source.url} target="_blank" rel="noreferrer" aria-label={`Source ${source.id}: ${source.title}`}>{part}</a> : part;
  })}</p>;
}
function Controls({mode, setMode, franchise, setFranchise, disabled = false}) {
  return <div className="controls"><label>Retrieval method<select value={mode} onChange={e => setMode(e.target.value)} disabled={disabled}>{modes.map(m => <option key={m} value={m}>{labels[m]}{m === 'dense' ? ' · benchmark leader' : ''}</option>)}</select></label><label>Franchise<select value={franchise} onChange={e => setFranchise(e.target.value)} disabled={disabled}><option value="">All anime</option>{franchises.map(f => <option key={f}>{f}</option>)}</select></label></div>;
}
const examples = ['What is the premise of the original One Piece TV series?', 'Who gives Ichigo his powers in Bleach?', 'How many episodes does the original Naruto series have?'];
function Explore() {
  const [question, setQuestion] = useState(''), [messages, setMessages] = useState([]), [busy, setBusy] = useState(false), [status, setStatus] = useState(''), [error, setError] = useState('');
  const [mode, setMode] = useState('dense'), [franchise, setFranchise] = useState('');
  const controller = useRef(null), busyRef = useRef(false), latestMessage = useRef(null);
  useEffect(() => {
    if(messages.length) latestMessage.current?.scrollIntoView({block:'start',behavior:'instant'});
  }, [messages.length]);
  useEffect(() => () => controller.current?.abort(), []);
  async function ask(e, suggested) {
    e?.preventDefault(); const q = (suggested ?? question).trim(); if (!q || busyRef.current) return;
    busyRef.current = true;setBusy(true);setError('');setStatus('Searching the anime catalog…');setQuestion('');
    const id = crypto.randomUUID(); const history = messages.filter(m => m.complete).map(m => m.question).slice(-6);
    setMessages(old => [...old, {id, question: q, answer: '', records: [], sources: [], complete: false}]);
    controller.current = new AbortController();
    const update = change => setMessages(old => old.map(m => m.id === id ? {...m, ...change(m)} : m));
    try {
      await streamChat({question: q, history, mode, franchise}, event => {
        if (event.type === 'route') update(() => ({route: event}));
        if (event.type === 'status') setStatus(event.message);
        if (event.type === 'retrieval') {update(() => ({records: event.records, resolvedQuestion: event.question, mode: event.mode, retrievalMs: event.retrievalMs}));setStatus('Writing an answer from the retrieved records…');}
        if (event.type === 'delta') update(m => ({answer: m.answer + event.text}));
        if (event.type === 'replace') update(() => ({answer: event.text}));
        if (event.type === 'done') update(() => ({sources: event.sources, complete: true}));
      }, controller.current.signal);
    } catch (e) {
      const message = e.name === 'AbortError' ? 'Generation stopped. Any partial answer is incomplete.' : e.message;
      setError(message);update(() => ({error: message}));setQuestion(q);
    } finally {setBusy(false);busyRef.current = false;setStatus('');}
  }
  return <section><div className="hero"><div><div className="eyebrow">Anime discovery / Ask the catalog</div><h1>Anime stories.<br/>Search with sources.</h1><p className="intro muted">Ask about anime premises, studios, years, and episode counts. Answers use a catalog of 2,000 titles, with sources you can inspect.</p></div><div className="art"><div className="art-label">Inside the evaluation set</div>{franchises.map((f, i) => <div className="world-row" key={f}><strong>{f}</strong><span>{['Pirates', 'Soul Reapers', 'Adventure', 'Shinobi'][i]}</span></div>)}</div></div>
    <div className="conversation">{messages.map(m => <article className="panel message" key={m.id} ref={m.id === messages.at(-1)?.id ? latestMessage : undefined}><h2>{m.question}</h2><div className="label">{m.mode ? (labels[m.mode] || 'Catalog lookup') : 'Retrieving'}{m.retrievalMs != null && ` · ${Math.round(m.retrievalMs)} ms retrieval`}{!m.complete && (m.error ? ' · Incomplete' : ' · Generating…')}</div>{m.route && <details><summary>How this answer was produced</summary><p>{m.route.tier} · {m.route.model || 'No model'}: {m.route.reason}</p></details>}<AnswerText text={m.answer} records={m.records}/>{m.error && <p className="error">{m.error}</p>}{m.complete && <div className="sources"><h3>Sources cited in the answer</h3>{m.sources.length ? m.sources.map(s => <Source key={s.id} source={s}/>) : <p className="muted">No sources cited. The catalog may not contain the requested information.</p>}</div>}{m.records.length > 0 && <details><summary>Inspect all {m.records.length} retrieved records</summary><p className="muted">Search question: {m.resolvedQuestion}</p>{m.records.map(s => <Source key={s.id} source={s}/>)}</details>}</article>)}</div>
    <div className="panel composer"><form onSubmit={ask}><label htmlFor="question">{messages.length ? 'Ask a follow-up question' : 'Ask the anime catalog'}</label><div className="search"><textarea id="question" rows={3} value={question} onChange={e => setQuestion(e.target.value)} maxLength={1000} placeholder="What is Bleach about?" disabled={busy}/><button className="primary" disabled={busy || !question.trim()}>Ask anime atlas</button>{busy && <button type="button" className="chip" onClick={() => controller.current?.abort()}>Stop generation</button>}</div></form><Controls {...{mode, setMode, franchise, setFranchise}} disabled={busy}/><p className="muted help">Follow-ups use your last six completed questions. Detailed episode events may be outside this catalog.</p>{!messages.length && <div className="chips">{examples.map((q, i) => <button disabled={busy} className="chip" key={q} onClick={() => ask(null, q)}>{['One Piece’s story', 'Ichigo’s powers', 'Naruto episode count'][i]}</button>)}</div>}{messages.length > 0 && <button disabled={busy} className="chip" onClick={() => {setMessages([]);setError('');setQuestion('');}}>New conversation</button>}<p role="status">{status}</p>{error && <p role="alert" className="error">{error}</p>}</div>
  </section>;
}
function Compare() {
 const [question, setQuestion] = useState('What is the premise of the original One Piece TV series?'), [franchise, setFranchise] = useState(''), [data, setData] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
 const abort = useRef(); useEffect(() => () => abort.current?.abort(), []);
 async function run(e) {e.preventDefault();setBusy(true);setError('');setData(null);abort.current = new AbortController();try {setData(await getJSON('/api/compare', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({question, franchise}), signal: abort.current.signal}));} catch (e) {if(e.name !== 'AbortError')setError(e.message);} finally{setBusy(false);}}
 return <section><div className="eyebrow">Retrieval / Compare methods</div><h1>Retrieval comparison</h1><p className="intro muted">Run the same question through dense search, BM25, and hybrid RRF. Each column shows the actual top five catalog records.</p><form className="panel" onSubmit={run}><label htmlFor="compare-question">Question to compare</label><div className="search"><textarea id="compare-question" rows={3} value={question} onChange={e=>setQuestion(e.target.value)} maxLength={1000} required/><button className="primary" disabled={busy || !question.trim()}>{busy ? 'Searching…' : 'Compare retrieval'}</button></div><label>Franchise<select value={franchise} onChange={e=>setFranchise(e.target.value)}><option value="">All anime</option>{franchises.map(f=><option key={f}>{f}</option>)}</select></label></form>{error && <p role="alert" className="error">{error}</p>}<div className="compare">{data?.results.map(r=><article className="panel" key={r.mode}><h2>{labels[r.mode]}</h2><p className="muted">{Math.round(r.retrievalMs)} ms retrieval</p>{r.records.length ? r.records.map((s,i)=><div key={s.id} className="rank"><b>{i+1}</b><Source source={s}/></div>) : <p>No matching records.</p>}</article>)}</div><div className="note">Raw scores use different scales and should not be compared across methods. Times exclude question embedding. This view performs retrieval only; it does not generate answers.</div></section>;
}
function Bar({value, mode}) {return <div className="track" aria-hidden="true"><div className="fill" style={{width:`${value*100}%`, '--series':`var(--${mode})`}}/></div>;}
function Evaluations() {
 const [attempt,setAttempt] = useState(0), [report,setReport] = useState(null), [error,setError] = useState(''), [metric,setMetric] = useState('hitAt5'), [franchise,setFranchise] = useState('All franchises'), [caseId,setCaseId] = useState('op-title');
 useEffect(()=>{setError('');const controller=new AbortController();getJSON('/api/evaluations',{signal:controller.signal}).then(setReport).catch(e=>{if(e.name!=='AbortError')setError(e.message)});return()=>controller.abort();},[attempt]);
 if(error)return <section className="panel"><h1>Evaluation report unavailable</h1><p role="alert" className="error">{error}</p><p className="muted">This report uses saved results and does not require AI credits.</p><button className="primary" onClick={()=>setAttempt(n=>n+1)}>Retry loading report</button></section>;
 if(!report)return <p role="status">Loading saved evaluation report…</p>;
 const cases=report.rows.filter(r=>r.mode==='hybrid'&&(franchise==='All franchises'||r.franchise===franchise));const selected=cases.find(r=>r.caseId===caseId)||cases[0];
 return <section><div className="dash-title"><div className="eyebrow">Evaluation / Saved benchmark</div><div className="sectionhead"><h1>Evaluation overview</h1><span className="badge">{new Date(report.createdAt).toLocaleDateString('en-GB',{timeZone:'Asia/Kolkata'})} · Saved run</span></div><p className="intro muted">A small development benchmark across four anime franchises. Inspect the successes, misses, and saved answers.</p></div>
 <div className="stats">{[[report.corpusSize.toLocaleString(),'Anime records'],[report.answerSummary.attempted,'Test questions'],[3,'Retrieval methods'],['4 / 4','Unknown answers declined']].map(([n,l])=><div className="panel stat" key={l}><strong>{n}</strong><span>{l}</span></div>)}</div>
 <div className="dashboard-grid"><article className="panel"><div className="chart-head"><h2>Retrieval performance</h2><div className="toggle">{[['hitAt5','Hit@5'],['mrrAt5','MRR@5']].map(([v,l])=><button key={v} aria-pressed={metric===v} onClick={()=>setMetric(v)}>{l}</button>)}</div></div><p className="chart-sub">{metric==='hitAt5'?'Expected source in the top five':'Reciprocal rank of the expected source'} · higher is better</p>{modes.map(m=><div className="chart-row" key={m}><span>{labels[m]}</span><Bar value={report.summary[m][metric]} mode={m}/><span className="chart-value">{metric==='hitAt5'?Math.round(report.summary[m][metric]*100)+'%':report.summary[m][metric].toFixed(3)}</span></div>)}<div className="scale"><span>0</span><span>{metric==='hitAt5'?'50%':'0.5'}</span><span>{metric==='hitAt5'?'100%':'1'}</span></div></article>
 <article className="panel"><h2>Results by anime</h2><p className="chart-sub">Hit@5 · Five answerable questions per franchise</p><div className="tablewrap"><table className="heat-table"><thead><tr><th>Anime</th>{modes.map(m=><th key={m}>{labels[m]}</th>)}</tr></thead><tbody>{franchises.map(f=><tr key={f}><th scope="row">{f}</th>{modes.map(m=>{const {hits,total}=franchiseHits(report,f,m);return <td key={m} style={{background:`rgba(68,157,130,${.07+hits/total*.26})`}}><strong>{Math.round(hits/total*100)}%</strong><small>{hits}/{total}</small></td>;})}</tr>)}</tbody></table></div></article></div>
 <article className="panel chart-wide"><h2>Answer checks</h2><p className="chart-sub">Hybrid answers only. Automated checks do not measure semantic faithfulness.</p><div className="checks">{[['expectedTermsPresent','Expected terms'],['abstentionCorrect','Answer / abstain decision'],['citationsConsistent','Citation consistency']].map(([k,l])=>{const {hits,total}=answerCheck(report,k);return <div className="check" key={k}><strong>{hits}/{total}</strong><Bar value={hits/total} mode="dense"/><p>{l}</p></div>;})}</div></article>
 <div className="panel"><h2>Retrieval benchmark</h2><div className="tablewrap"><table><thead><tr><th>Method</th><th>Hit@5</th><th>MRR@5</th><th>Mean retrieval</th></tr></thead><tbody>{modes.map(m=><tr key={m}><td>{labels[m]}</td><td>{Math.round(report.summary[m].hitAt5*report.summary[m].answerableQueries)}/{report.summary[m].answerableQueries}</td><td>{report.summary[m].mrrAt5.toFixed(3)}</td><td>{Math.round(report.summary[m].meanRetrievalMs)} ms</td></tr>)}</tbody></table></div></div>
 <div className="note">Dense search leads this benchmark. Hybrid misses original-series records on some questions. Citation validity does not establish that a claim is supported. The live app uses a streaming prompt; these saved answer checks describe the earlier structured-answer evaluation.</div>
 <div className="panel cases"><h2>Look inside a test case</h2><div className="controls"><label>Filter test cases by franchise<select value={franchise} onChange={e=>setFranchise(e.target.value)}><option>All franchises</option>{franchises.map(f=><option key={f}>{f}</option>)}</select></label><label>Benchmark question<select value={selected.caseId} onChange={e=>setCaseId(e.target.value)}>{cases.map(c=><option key={c.caseId} value={c.caseId}>{c.question}</option>)}</select></label></div><div className="caseanswer"><h3>{selected.question}</h3><div className="label">{selected.franchise} · {selected.kind} · Saved hybrid answer</div><p>{selected.answer?.answer || 'No saved answer.'}</p><div className="chips">{Object.entries(selected.answerMetrics||{}).filter(([,v])=>v!==null).map(([k,v])=><span className="badge" key={k}>{k.replace(/([A-Z])/g,' $1')}: {v?'Pass':'Fail'}</span>)}</div><p className="muted">Retrieved: {selected.retrieved.map(r=>r.title).join(' · ')}</p></div></div><details className="limitations"><summary>Methodology and limitations</summary><ul>{report.limitations.map(l=><li key={l}>{l}</li>)}</ul><p>Embedding: {report.embeddingModel} · {report.dimensions} dimensions. Answer model: {report.answerModel}. RRF k={report.rrfK}. Candidate limit: {report.candidateLimit}.</p></details></section>;
}
export function App() {
 const [page,setPage]=useState('explore');
 return <><a className="skip" href="#main">Skip to content</a><header><div className="brand">anime atlas<span>.</span></div><nav aria-label="Main navigation">{[['explore','Explore'],['compare','Compare retrieval'],['evals','Evaluations']].map(([id,label])=><button key={id} className={page===id?'active':''} aria-current={page===id?'page':undefined} onClick={()=>{setPage(id);window.scrollTo(0,0);}}>{label}</button>)}</nav><span className="badge">Live catalog search<br/>Saved evaluation evidence</span></header><main id="main"><div hidden={page!=='explore'}><Explore/></div><div hidden={page!=='compare'}><Compare/></div>{page==='evals'&&<Evaluations/>}</main><footer><span>anime atlas. · A project by Ritik Gupta</span><span>Synopsis-level knowledge · Sources via MyAnimeList dataset</span></footer></>;
}
createRoot(document.getElementById('root')).render(<App/>);
