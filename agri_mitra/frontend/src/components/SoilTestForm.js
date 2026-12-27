import React, { useState } from 'react';
import { Check, FlaskConical, Save } from 'lucide-react';
import api from '../services/api';

function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0, 10);
}

const FIELDS = [
  { key: 'nitrogen', label: 'Nitrogen (N)', unit: 'ppm', placeholder: 'e.g. 72', max: 500 },
  { key: 'phosphorus', label: 'Phosphorus (P)', unit: 'ppm', placeholder: 'e.g. 38', max: 300 },
  { key: 'potassium', label: 'Potassium (K)', unit: 'ppm', placeholder: 'e.g. 41', max: 600 },
  { key: 'soil_ph', label: 'Soil pH', unit: '', placeholder: 'e.g. 6.5', max: 14 },
];

// Farmer-entered soil test (N/P/K/pH). Temperature, humidity and soil moisture
// come from the Arduino separately — never entered here, never faked.
export default function SoilTestForm({ farmId, onSaved }) {
  const [form, setForm] = useState({
    recorded_on: todayISO(), nitrogen: '', phosphorus: '', potassium: '', soil_ph: ''
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function updateField(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
  }

  async function saveTest(event) {
    event.preventDefault();
    const payload = {
      farm_id: farmId,
      recorded_on: form.recorded_on,
      nitrogen: form.nitrogen === '' ? null : Number(form.nitrogen),
      phosphorus: form.phosphorus === '' ? null : Number(form.phosphorus),
      potassium: form.potassium === '' ? null : Number(form.potassium),
      soil_ph: form.soil_ph === '' ? null : Number(form.soil_ph),
    };
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.post('/soil', payload);
      setMessage('Soil test saved — it now feeds the dashboard and crop advisor.');
      setForm((f) => ({ ...f, nitrogen: '', phosphorus: '', potassium: '', soil_ph: '' }));
      onSaved?.();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save the soil test.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="soil-test-form surface-card">
      <div className="card-heading">
        <div><span className="section-kicker">SOIL INFORMATION</span><h3>Record soil test</h3></div>
        <FlaskConical size={20} className="card-icon" />
      </div>

      <form onSubmit={saveTest} noValidate>
        <label className="soil-date-field">
          <span>Test date</span>
          <input name="recorded_on" type="date" value={form.recorded_on} onChange={updateField} required />
        </label>

        <div className="soil-fields">
          {FIELDS.map(({ key, label, unit, placeholder, max }) => (
            <label className="soil-field" key={key}>
              <span>{label}</span>
              <div className="soil-input-wrap">
                <input
                  name={key}
                  type="number"
                  min="0"
                  max={max}
                  step="any"
                  placeholder={placeholder}
                  value={form[key]}
                  onChange={updateField}
                />
                {unit && <small>{unit}</small>}
              </div>
            </label>
          ))}
        </div>

        <p className="soil-source-note">
          Temperature, humidity and soil moisture come automatically from the Arduino sensor —
          they are <strong>not</strong> entered here.
        </p>

        {error && <div className="form-error">{error}</div>}
        {message && <div className="form-notice"><Check size={15} /> {message}</div>}

        <button className="button button-primary soil-submit" type="submit" disabled={saving || !farmId}>
          <Save size={15} /> {saving ? 'Saving…' : 'Save soil data'}
        </button>
      </form>
    </div>
  );
}