import React, { useEffect, useMemo, useRef, useState } from "react";
import "./styles/checklist.css";

// Checklist 2027 — la misma vista que la hoja "Seguros 2027 — matriz por
// proveedor": una tabla por sector (PCP, Especialistas, Salud mental), los
// seguros en filas y los proveedores en columnas.
//
// El estado de cada celda se calcula a partir del tracker (tabla insurances),
// así que cambia solo cuando se actualiza una fila. Regla: "En red" solo si la
// fila está In Network Y la nota dice que se confirmó en una fuente oficial
// ("Checklist MM/DD/YYYY: En red (confirmado …)"). Un In Network sin confirmar
// se muestra como "Verificar".

export const STATES = {
  en_red:    { label: "En red",                cls: "ck-green" },
  aprobado:  { label: "Aprobado, falta fecha", cls: "ck-blue" },
  aplicado:  { label: "Aplicado",              cls: "ck-yellow" },
  grupo:     { label: "Aplicado por grupo",    cls: "ck-yellow-soft" },
  accion:    { label: "Acción nuestra",        cls: "ck-purple" },
  verificar: { label: "Verificar",             cls: "ck-orange" },
  sin:       { label: "Sin aplicar",           cls: "ck-gray" },
  denegado:  { label: "Denegado / cerrado",    cls: "ck-red" },
  na:        { label: "No aplica",             cls: "ck-gray-soft" },
};
const ORDER = ["en_red", "aprobado", "aplicado", "grupo", "accion", "verificar", "denegado", "sin", "na"];

const N = (x) => (x.name || "").trim();
const isUHC = (x) => /^United ?Health ?care$/i.test(N(x));
const P = {
  medicare: (x) => N(x) === "Medicare",
  medicaid: (x) => N(x) === "Medicaid",
  aetnaCom: (x) => /^Aetna( Comercial)?$/.test(N(x)),
  aetnaMed: (x) => N(x) === "Aetna Medicare",
  abh: (x) => N(x) === "Aetna Medicaid" || /^BSN/.test(N(x)),
  oscar: (x) => N(x) === "Oscar",
  fb: (x) => /^Florida Blue( - My Blue)?$/.test(N(x)),
  fbMed: (x) => N(x) === "Florida Blue - Medicare",
  uhc: (x) => isUHC(x) && x.type !== "Medicare" && x.type !== "Medicaid",
  uhcMa: (x) => isUHC(x) && x.type === "Medicare",
  uhcCp: (x) => isUHC(x) && x.type === "Medicaid",
  cigna: (x) => N(x) === "Cigna",
  ambetter: (x) => /^Ambetter/.test(N(x)),
  ambSun: (x) => /^Ambetter/.test(N(x)) || N(x) === "Sunshine",
  molina: (x) => /^Molina( Marketplace)?$/.test(N(x)),
  molinaMcd: (x) => N(x) === "Molina Medicaid",
  sunshine: (x) => N(x) === "Sunshine",
  fcc: (x) => /Florida Community Care/i.test(N(x)),
  curative: (x) => N(x) === "Curative",
  wellcare: (x) => /^WellCare/i.test(N(x)),
  humana: (x) => /^HUMANA$/i.test(N(x)) || /^Humana Group Contract|^CarePlus Group Contract/i.test(N(x)),
  solis: (x) => /^Solis Health Plans/.test(N(x)),
  optum: (x) => N(x) === "Optum" || /Optum Behavioral/i.test(N(x)),
  evernorth: (x) => /^Evernorth/i.test(N(x)),
  carelon: (x) => /^Carelon/i.test(N(x)),
  lucet: (x) => /^Lucet/i.test(N(x)),
  headway: (x) => /Headway/i.test(N(x)),
  humanaBh: (x) => /^Humana Behavioral/i.test(N(x)),
};

// doctorName exacto como está en el tracker → encabezado corto
const D = {
  V: ["Enrique Vazquez Escarpanter", "Vazquez-Escarpanter, MD"],
  J: ["Mario A Jimenez", "Jimenez, MD"],
  PF: ["Pedro M Fernandez", "P. Fernandez, APRN"],
  Y: ["Yalit M Raymond Kassab", "Yalit Raymond Kassab, APRN"],
  B: ["Armand J Bermudez", "Bermudez, MD (neumología)"],
  W: ["Hailin Wu", "Wu, AP (acupuntura)"],
  G: ["Ariel Goitia", "Goitia, MD (psiquiatría)"],
  A: ["ADA FERNANDEZ", "Ada Fernandez, PMHNP"],
  I: ["ISABEL FERNANDEZ", "Isabel Fernandez, PMHNP"],
};

export const SECTORS = [
  {
    id: "pcp", title: "PCP", docs: ["V", "J", "PF", "Y"],
    rows: [
      ["Medicare", P.medicare], ["Medicaid FFS", P.medicaid], ["Aetna comercial", P.aetnaCom],
      ["Aetna Medicare", P.aetnaMed], ["Aetna Better Health", P.abh], ["Oscar", P.oscar],
      ["Florida Blue", P.fb], ["Florida Blue Medicare", P.fbMed], ["UHC comercial", P.uhc],
      ["UHC Medicare Advantage", P.uhcMa], ["UHC Community Plan", P.uhcCp], ["Cigna", P.cigna],
      ["Ambetter", P.ambetter], ["Molina Marketplace", P.molina], ["Molina Medicaid", P.molinaMcd],
      ["Sunshine Medicaid", P.sunshine], ["Curative", P.curative], ["WellCare", P.wellcare, "group"],
      ["Humana / CarePlus", P.humana, "group"], ["Solis", P.solis, "group"],
    ],
  },
  {
    id: "esp", title: "Especialistas", docs: ["B", "W"],
    na: { "Medicaid FFS|W": 1, "Optum Physical Health|B": 1 },
    rows: [
      ["Medicare", P.medicare], ["Medicaid FFS", P.medicaid], ["Aetna comercial", P.aetnaCom],
      ["Aetna Medicare", P.aetnaMed], ["Aetna Better Health", P.abh], ["Oscar", P.oscar],
      ["Florida Blue", P.fb], ["UHC comercial", P.uhc], ["Cigna", P.cigna], ["Ambetter", P.ambetter],
      ["Molina", P.molina], ["Sunshine Medicaid", P.sunshine], ["Florida Community Care", P.fcc],
      ["Curative", P.curative], ["Optum Physical Health", P.optum], ["Humana / CarePlus", P.humana, "group"],
    ],
  },
  {
    id: "sm", title: "Salud mental", docs: ["G", "A", "I"],
    rows: [
      ["Medicare", P.medicare], ["Medicaid FFS", P.medicaid], ["Aetna comercial", P.aetnaCom],
      ["Aetna Medicare", P.aetnaMed], ["BSN (Aetna Better Health)", P.abh],
      ["Optum / UBH (UHC, UMR, Oscar)", P.optum], ["Cigna", P.cigna],
      ["Evernorth (Cigna conductual)", P.evernorth], ["Carelon", P.carelon, "group"],
      ["Florida Blue / Lucet", P.lucet], ["Molina", P.molina], ["Ambetter / Sunshine", P.ambSun],
      ["Curative", P.curative], ["Headway", P.headway], ["Humana Behavioral", P.humanaBh],
    ],
  },
];


// Fila que se crea en el tracker cuando una casilla no tiene ninguna y se
// edita desde aquí: [nombre del seguro, tipo]. El nombre tiene que cumplir el
// filtro de su fila (P.*) para que la casilla la vuelva a encontrar.
const NEW_ROW = {
  "Medicare": ["Medicare", "Medicare"], "Medicaid FFS": ["Medicaid", "Medicaid"],
  "Aetna comercial": ["Aetna", "HMO"], "Aetna Medicare": ["Aetna Medicare", "Medicare"],
  "Aetna Better Health": ["Aetna Medicaid", "Medicaid"], "BSN (Aetna Better Health)": ["Aetna Medicaid", "Medicaid"],
  "Oscar": ["Oscar", "HMO"], "Florida Blue": ["Florida Blue", "Other"],
  "Florida Blue Medicare": ["Florida Blue - Medicare", "Medicare"], "UHC comercial": ["United HealthCare", "HMO"],
  "UHC Medicare Advantage": ["United HealthCare", "Medicare"], "UHC Community Plan": ["United HealthCare", "Medicaid"],
  "Cigna": ["Cigna", "Other"], "Ambetter": ["Ambetter", "Other"], "Ambetter / Sunshine": ["Ambetter", "Other"],
  "Molina Marketplace": ["Molina", "Other"], "Molina": ["Molina", "Other"], "Molina Medicaid": ["Molina Medicaid", "Medicaid"],
  "Sunshine Medicaid": ["Sunshine", "Medicaid"], "Florida Community Care": ["Florida Community Care", "Medicaid"],
  "Curative": ["Curative", "PPO"], "WellCare": ["WellCare", "Other"], "Humana / CarePlus": ["HUMANA", "Other"],
  "Solis": ["Solis Health Plans", "Medicare"], "Optum Physical Health": ["Optum", "Other"],
  "Optum / UBH (UHC, UMR, Oscar)": ["Optum", "Other"], "Evernorth (Cigna conductual)": ["Evernorth Behavioral Health", "Other"],
  "Carelon": ["Carelon Behavioral Health", "Other"], "Florida Blue / Lucet": ["Lucet (Florida Blue behavioral)", "Other"],
  "Headway": ["Headway", "Other"], "Humana Behavioral": ["Humana Behavioral Health", "Other"],
};

const today = () => { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`; };
const stripTag = (n) => (n || "").replace(/ ?\u00b7? ?Checklist \d{2}\/\d{2}\/\d{4}:[^\u00b7]*/g, "").replace(/\s*\u00b7\s*/g, " \u00b7 ").replace(/^ \u00b7 | \u00b7 $/g, "").trim();

// Arma la nota nueva: lo que ya decía la fila (sin la etiqueta anterior) +
// "Checklist MM/DD/AAAA: <estado> (<detalle>)".
function newNotes(oldNotes, st, detail) {
  let label = STATES[st].label;
  if (st === "en_red") label = `En red (confirmado ${today()}${detail ? " en " + detail : ""})`;
  else if (st === "aprobado") label = "Approved, effective date pending" + (detail ? " — " + detail : "");
  else if (st === "grupo") label = "Aplicado por grupo" + (detail ? " — " + detail : "");
  else if (st === "aplicado") label = "Applied" + (detail ? " — " + detail : "");
  else if (detail) label += " — " + detail;
  const base = stripTag(oldNotes);
  return (base ? base + " \u00b7 " : "") + `Checklist ${today()}: ${label}`;
}

const TAG = /Checklist \d{2}\/\d{2}\/\d{4}:\s*([^·]*)/;

// Estado de UNA fila del tracker
export function stateOfRow(r) {
  const notes = r.notes || "";
  const inNet = r.network === "In Network";
  const m = notes.match(TAG);
  const tag = m ? m[1] : "";
  if (tag) {
    if (/^En red/i.test(tag)) return inNet && /confirmad/i.test(tag) ? "en_red" : "verificar";
    if (/Acci[oó]n nuestra/i.test(tag)) return "accion";
    if (/Verificar/i.test(tag)) return "verificar";
    if (/Approved, effective date pending|Aprobado/i.test(tag)) return "aprobado";
    if (/por grupo/i.test(tag)) return "grupo";
    if (/Denegado|cerrado/i.test(tag)) return "denegado";
    if (/No aplica/i.test(tag)) return "na";
    if (/Sin aplicar/i.test(tag)) return "sin";
    if (/Applied|Aplicado|Pending/i.test(tag)) return "aplicado";
  }
  if (inNet) return "verificar";
  if (/denegad|denied|cerrad|closed to new/i.test(notes)) return "denegado";
  if (/appl|pending|submitted|enviado|aplicad|en espera/i.test(notes)) return "aplicado";
  return "sin";
}

function bestOf(states) {
  return states.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))[0];
}

export default function ChecklistMatrix({ insurances, onChanged }) {
  const [sector, setSector] = useState("pcp");
  const [open, setOpen] = useState(null); // {payer, doc, rows, st}
  const [edSt, setEdSt] = useState("sin");
  const [edDetail, setEdDetail] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const detailRef = useRef(null);
  // El editor va debajo de la tabla: al abrir una casilla se lleva a la vista.
  useEffect(() => { if (open && detailRef.current) detailRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [open]);

  function openCell(payer, k, rows, st) {
    setOpen({ payer, doc: k, rows, st });
    setEdSt(st); setEdDetail(""); setMsg("");
  }

  async function save() {
    if (!open) return;
    if (edSt === "en_red" && !edDetail.trim()) { setMsg("Para marcar En red escribe dónde se confirmó (portal, directorio, carta…)."); return; }
    setSaving(true); setMsg("");
    try {
      const docName = D[open.doc][0];
      const own = open.rows.filter((x) => x.doctorName === docName);
      const network = edSt === "en_red" ? "In Network" : "Out of Network";
      const targets = own.length ? own : [null];
      for (const x of targets) {
        const [nm, ty] = NEW_ROW[open.payer] || [open.payer, "Other"];
        const body = x
          ? { id: x.id, name: x.name, type: x.type, doctorName: x.doctorName, network, expiration: x.expiration, notes: newNotes(x.notes, edSt, edDetail.trim()) }
          : { name: nm, type: ty, doctorName: docName, network, expiration: null, notes: newNotes("", edSt, edDetail.trim()) };
        const r = await fetch("/api/save-insurance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.ok === false) throw new Error(j.error || `HTTP ${r.status}`);
      }
      setMsg(own.length > 1 ? `Guardado en ${own.length} filas del tracker.` : own.length ? "Guardado en el tracker." : "Fila creada en el tracker.");
      setOpen(null);
      onChanged && (await onChanged());
    } catch (e) {
      setMsg("No se pudo guardar: " + e.message);
    } finally { setSaving(false); }
  }

  const grid = useMemo(() => {
    const out = {};
    for (const s of SECTORS) {
      out[s.id] = s.rows.map(([label, match, byGroup]) => {
        // Solo los contratos que se solicitan a nivel de grupo (WellCare,
        // Humana/CarePlus, Solis, Carelon) heredan el estado de la fila
        // "no provider". En los demás, que exista un contrato de grupo no dice
        // nada de un proveedor concreto.
        const groupRows = byGroup ? insurances.filter((x) => !x.doctorName && match(x)) : [];
        const cells = s.docs.map((k) => {
          const [docName] = D[k];
          const rows = insurances.filter((x) => x.doctorName === docName && match(x) && !/HBOT/i.test(N(x)));
          let st;
          if (rows.length) st = bestOf(rows.map(stateOfRow));
          else if (s.na && s.na[`${label}|${k}`]) st = "na";
          else if (groupRows.some((g) => stateOfRow(g) === "aplicado" || stateOfRow(g) === "grupo")) st = "grupo";
          else if (groupRows.some((g) => g.network === "In Network")) st = "verificar";
          else st = "sin";
          return { k, st, rows: rows.length ? rows : groupRows };
        });
        return { label, cells };
      });
    }
    return out;
  }, [insurances]);

  const sec = SECTORS.find((s) => s.id === sector);
  const rows = grid[sector] || [];
  const counts = {};
  rows.forEach((r) => r.cells.forEach((c) => { counts[c.st] = (counts[c.st] || 0) + 1; }));

  return (
    <div className="panel ck-panel">
      <div className="ck-tabs" role="tablist">
        {SECTORS.map((s) => (
          <button key={s.id} role="tab" aria-selected={sector === s.id}
            className={"ck-tab" + (sector === s.id ? " on" : "")} onClick={() => { setSector(s.id); setOpen(null); setMsg(""); }}>
            {s.title}
          </button>
        ))}
      </div>

      <div className="mx-legend">
        {ORDER.map((k) => (
          <span key={k} className="mx-lg"><i className={"ck-dot " + STATES[k].cls} />{STATES[k].label}{counts[k] ? ` (${counts[k]})` : ""}</span>
        ))}
      </div>

      <div className="mx-wrap">
        <table className="mx-table ck-table">
          <thead>
            <tr>
              <th className="mx-first">Seguro</th>
              {sec.docs.map((k) => <th key={k}>{D[k][1]}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="mx-first">{r.label}</td>
                {r.cells.map((c) => {
                  const isOpen = open && open.payer === r.label && open.doc === c.k;
                  return (
                    <td key={c.k}>
                      <button type="button" className={"ck-cell " + STATES[c.st].cls + (isOpen ? " sel" : "")}
                        title={c.rows.map((x) => `${x.name} (${x.type}) · ${x.network}${x.notes ? " · " + x.notes : ""}`).join("\n") || "Sin fila en el tracker"}
                        onClick={() => (isOpen ? setOpen(null) : openCell(r.label, c.k, c.rows, c.st))}>
                        {STATES[c.st].label}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {msg && !open && <p className="ck-msg">{msg}</p>}

      {open && (
        <div className="ck-detail" ref={detailRef}>
          <b>{open.payer} · {D[open.doc][1]}</b>
          <div className="ck-editor">
            <label>Estado
              <select value={edSt} onChange={(e) => setEdSt(e.target.value)} className="p-2 rounded ks-field text-sm">
                {ORDER.map((k) => <option key={k} value={k}>{STATES[k].label}</option>)}
              </select>
            </label>
            <label className="ck-grow">{edSt === "en_red" ? "¿Dónde se confirmó? (obligatorio)" : "Detalle (opcional)"}
              <input value={edDetail} onChange={(e) => setEdDetail(e.target.value)} className="p-2 rounded ks-field text-sm"
                placeholder={edSt === "en_red" ? "p. ej. directorio Oscar 2027, sede 14740" : "p. ej. caso 12345, enviado por fax"} />
            </label>
            <button type="button" className="btn-pri" onClick={save} disabled={saving}>{saving ? "Guardando…" : "Guardar"}</button>
            <button type="button" className="mx-chip ghost" onClick={() => setOpen(null)} disabled={saving}>Cancelar</button>
          </div>
          {msg && <p className="ck-msg">{msg}</p>}
          <p className="ck-notes">
            {open.rows.filter((x) => x.doctorName === D[open.doc][0]).length
              ? "Se actualiza la fila de este proveedor en el tracker: el estado reemplaza la etiqueta Checklist anterior y el resto de la nota se conserva."
              : "No hay fila de este proveedor: al guardar se crea una nueva en el tracker."}
          </p>
          {open.rows.length === 0 ? <p>No hay ninguna fila en el tracker para esta combinación.</p> : (
            <ul>
              {open.rows.map((x) => (
                <li key={x.id}><span className="ck-mono">#{x.id}</span> {x.name} ({x.type}) · <b>{x.network}</b>{x.doctorName ? "" : " · contrato de grupo"}<br /><span className="ck-notes">{x.notes || "—"}</span></li>
              ))}
            </ul>
          )}
        </div>
      )}

      <p className="mx-hint ck-foot">
        <b>En red</b> = In Network en el tracker <i>y</i> confirmado en una fuente oficial (la nota dice “confirmado”).
        Un In Network sin confirmar sale como <b>Verificar</b>. <b>Acción nuestra</b> = está en red pero con otro grupo o sede; falta añadir el TIN o la sede 14740 de KSMC.
        Haz clic en una celda para ver sus filas del tracker y cambiar el estado.
      </p>
    </div>
  );
}
