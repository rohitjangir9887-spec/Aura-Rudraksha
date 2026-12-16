import React, { useState } from "react";
import { User, Clock, MapPin, Calendar, Calculator, Grid2X2, X, ChartColumn, ArrowRight } from "lucide-react";
import { auraAiClient } from "../lib/auraAiClient";
import "./FloatingVedicForms.css";

function Card({ title, icon: Icon, onClose, children }) {
  return (
    <section className="floating-vedic-card" aria-label={title} onKeyDown={event => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    }}>
      <div className="floating-vedic-heading">
        <Icon size={18} aria-hidden="true" />
        <strong>{title}</strong>
        <button type="button" aria-label={`Close ${title}`} onClick={onClose}><X size={16} /></button>
      </div>
      {children}
    </section>
  );
}

function Field({ label, icon: Icon, type = "text", ...props }) {
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return (
    <label className="floating-vedic-row">
      {label}
      <span>
        <Icon size={15} aria-hidden="true" />
        <input type={type} max={type === "date" ? today : undefined} {...props} />
      </span>
    </label>
  );
}

export function FloatingBirthForm({ value, onChange, onClose, onSubmit }) {
  const bind = key => ({
    value: value[key],
    onChange: event => onChange({ ...value, [key]: event.target.value })
  });
  return (
    <Card title="कुंडली (जन्म विवरण)" icon={Grid2X2} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <Field label="नाम" icon={User} placeholder="अपना नाम लिखें" required {...bind("name")} />
        <Field label="जन्म तिथि" icon={Calendar} type="date" required {...bind("dob")} />
        <Field label="जन्म समय" icon={Clock} type="time" {...bind("time")} />
        {!value.time && <small>समय खाली रखने पर दोपहर 12 बजे माना जाएगा।</small>}
        <Field label="जन्म स्थान" icon={MapPin} placeholder="शहर, राज्य" required {...bind("place")} />
        <label className="floating-vedic-row">
          विषय
          <select {...bind("concern")}>
          <option value="all">संपूर्ण जीवन मार्गदर्शन (All Concerns)</option>
          <option value="career">नौकरी, पदोन्नति व नेतृत्व (Career)</option>
          <option value="business">व्यापार व व्यवसाय वृद्धि (Business)</option>
          <option value="finance">धन समृद्धि व ऋण मुक्ति (Wealth)</option>
          <option value="health">स्वास्थ्य, ऊर्जा व दीर्घायु (Health)</option>
          <option value="peace">मानसिक शांति व एकाग्रता (Mental Peace)</option>
          <option value="marriage">विवाह व दांपत्य सुख (Marriage)</option>
          <option value="love">प्रेम संबंध व आकर्षण (Relationships)</option>
          <option value="family">पारिवारिक शांति व सद्भाव (Family)</option>
          <option value="children">संतान सुख व कल्याण (Children)</option>
          <option value="education">विद्या, पढ़ाई व परीक्षा (Education)</option>
          <option value="property">भूमि, भवन व वाहन सुख (Property)</option>
          <option value="foreign_travel">विदेश यात्रा योग (Foreign Travel)</option>
          <option value="legal">कोर्ट-कचहरी व सुरक्षा (Protection)</option>
          <option value="shani_dosha">शनि साढ़े साती व राहु-केतु शांति (Dosha Shanti)</option>
          <option value="spiritual">आध्यात्मिक उन्नति व साधना (Spiritual)</option>
          <option value="general">सर्वकल्याण व रक्षा (General)</option>
          <option value="custom">अन्य विशेष संकल्प (Custom)</option>
          </select>
        </label>
        <button type="submit"><Grid2X2 size={16} />{value.id ? "कुंडली अपडेट करें" : "कुंडली बनाएं"}</button>
      </form>
    </Card>
  );
}

function NumberGrid({ result, hasName }) {
  const numbers = [["Mulank", result.mulank], ["Bhagyank", result.bhagyank], ["Name number", hasName ? result.namank : "–"]];
  return (
    <div className="floating-vedic-grid" aria-live="polite">
      <strong>Lo Shu Grid · जन्म तिथि</strong>
      <table aria-label="Lo Shu Grid">
        <tbody>
          {[[4, 9, 2], [3, 5, 7], [8, 1, 6]].map(row =>
            <tr key={row[0]}>{row.map(n => {
              const digits = [...result.dob].filter(ch => ch === String(n)).join("");
              return <td key={n} aria-label={`${n} × ${digits.length}`}>{digits || "–"}</td>;
            })}</tr>
          )}
        </tbody>
      </table>
      <dl>{numbers.map(([label, n]) => <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl>
    </div>
  );
}

export function FloatingNumerology({ birth, onClose, onAsk, presentationMode }) {
  const [name, setName] = useState(birth?.name || "");
  const [dob, setDob] = useState(birth?.dob || "");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasName = /[a-z]/i.test(name);
  async function analyze(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    const response = await auraAiClient.calculateNumerology({ name: name.trim(), dob });
    setBusy(false);
    if (response.success && response.data?.dob === dob) setResult(response.data);
    else setError(true);
  }
  return (
    <Card title="Numerology" icon={Calculator} onClose={onClose}>
      <form onSubmit={analyze} onChange={() => { setResult(null); setError(false); }}>
        <Field label="नाम" icon={User} value={name} onChange={e => setName(e.target.value)} disabled={busy} placeholder="Name (optional)" />
        {name && !hasName && <small>नामांक के लिए नाम अंग्रेज़ी में लिखें।</small>}
        <Field label="जन्म तिथि" icon={Calendar} type="date" required value={dob} onChange={e => setDob(e.target.value)} disabled={busy} />
        {error && <div role="alert">गणना नहीं हो पाई। फिर प्रयास करें।</div>}
        {result && <NumberGrid result={result} hasName={hasName} />}
        <button type="submit" disabled={busy}><ChartColumn size={16} />{busy ? "गणना जारी है…" : "Analyze"}</button>
      </form>
      {result && (
        <div className={`floating-vedic-reading ${presentationMode === "Handwriting" ? "chat-tool-handwriting" : ""}`}>
          <p><strong>{result.mulankProfile?.planet} · {result.bhagyankProfile?.planet}</strong></p>
          <p>{result.mulankProfile?.traits} {result.mulankProfile?.bestCareers}</p>
          <p>शुभ रंग · {result.luckyColors}<br />शुभ दिन · {result.luckyDays}<br />शुभ अंक · {result.luckyNumbers}</p>
          <p>रुद्राक्ष · {result.primaryRudraksha} · {result.supportRudraksha}<br />मंत्र · {result.beejMantra}</p>
          <button type="button" onClick={() => {
            onClose();
            onAsk(`मेरी जन्म तिथि ${dob}, मूलांक ${result.mulank}, भाग्यांक ${result.bhagyank}${hasName ? `, नामांक ${result.namank}` : ""}। मेरे करियर, धन और ${result.primaryRudraksha} के लाभ विस्तार से बताएं।`);
          }}>पंडितजी से विस्तार से पूछें <ArrowRight size={14} /></button>
        </div>
      )}
    </Card>
  );
}
