import React, { useState, useEffect, useMemo } from 'react';
import { estimateOOP, estimateWithCancellationRisk } from './utils/costCalculator.js';

const CARE_TYPES = [
  'Primary care', 'Internal medicine', 'Pediatrics', 'OB-GYN', 'Dermatology',
  'Cardiology', 'Orthopedics', 'Neurology', 'Psychiatry', 'Mental health therapy',
  'Physical therapy', 'Dentistry', 'Ophthalmology', 'ENT', 'Gastroenterology',
  'Endocrinology', 'Urology', 'Allergy and immunology', 'Oncology', 'Urgent care'
];

const INSURERS = [
  'Blue Cross Blue Shield', 'UnitedHealthcare', 'Aetna', 'Cigna', 'Humana',
  'Kaiser Permanente', 'Anthem', 'Medicare', 'Medicaid', 'Self-pay (no insurance)', 'Other'
];

const SYMPTOM_MAP = {
  headache: 'Primary care', fever: 'Primary care', cough: 'Primary care',
  pregnancy: 'OB-GYN', acne: 'Dermatology', rash: 'Dermatology',
  anxiety: 'Mental health therapy', depression: 'Psychiatry',
  'back pain': 'Physical therapy', heart: 'Cardiology', eye: 'Ophthalmology',
  tooth: 'Dentistry', allergy: 'Allergy and immunology'
};

function suggestCareType(q) {
  if (!q) return null;
  const lower = q.toLowerCase();
  for (const [k, v] of Object.entries(SYMPTOM_MAP)) {
    if (lower.includes(k)) return v;
  }
  return null;
}

function cancelBadge(rate) {
  if (rate < 5) return <span className="badge badge-green">Low ({rate}%)</span>;
  if (rate <= 10) return <span className="badge badge-yellow">Moderate ({rate}%)</span>;
  return <span className="badge badge-red">High ({rate}%)</span>;
}

function calcReliability(p) {
  const next = new Date(p.nextAvailable);
  const today = new Date('2026-12-05');
  const waitDays = Math.max(0, Math.round((next - today) / 86400000));
  let score = 100 - p.cancellationRate * 4 - p.doubleBookingDays * 6 - Math.min(waitDays, 14) * 1.5;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function Stars({ rating }) {
  const full = Math.floor(rating);
  return <span style={{ color: '#f59e0b' }}>{'★'.repeat(full)}{'☆'.repeat(5 - full)} <span style={{ color: '#555' }}>{rating.toFixed(1)}</span></span>;
}

function generateBusyTimes() {
  const busy = [];
  const today = new Date('2026-12-06');
  for (let d = 0; d < 14; d++) {
    const date = new Date(today);
    date.setDate(date.getDate() + d);
    const key = date.toISOString().slice(0, 10);
    if (Math.random() > 0.55) {
      const hour = [9, 10, 11, 13, 14, 15][Math.floor(Math.random() * 6)];
      busy.push({
        date: key,
        time: `${String(hour).padStart(2, '0')}:00`,
        title: Math.random() > 0.5 ? 'Team meeting' : 'Class'
      });
    }
  }
  return busy;
}

export default function App() {
  const [providers, setProviders] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [step, setStep] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [careType, setCareType] = useState('');
  const [location, setLocation] = useState('10001');
  const [insurance, setInsurance] = useState({
    provider: 'Blue Cross Blue Shield',
    planType: 'PPO',
    deductible: 1500,
    deductibleMet: 0,
    copay: 30,
    coinsurance: 20,
    oopMax: 5000,
    amountSpent: 0,
    networkStatus: 'in-network'
  });
  const [sortBy, setSortBy] = useState('relevance');
  const [filters, setFilters] = useState({ inNetwork: true, telehealth: false, noDoubleBook: false, lowCancel: false, gender: '' });
  const [selected, setSelected] = useState(null);
  const [compareIds, setCompareIds] = useState([]);
  const [page, setPage] = useState('home');
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState(null);
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [appointments, setAppointments] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [conflictMsg, setConflictMsg] = useState(null);
  const [alternatives, setAlternatives] = useState([]);
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [busyTimes, setBusyTimes] = useState([]);

  useEffect(() => {
    fetch('/data/providers.json').then(r => r.json()).then(setProviders).catch(() => {});
    fetch('/data/insuranceProfiles.json').then(r => r.json()).then(setProfiles).catch(() => {});
    const saved = localStorage.getItem('omnicura_user');
    if (saved) setUser(JSON.parse(saved));
    const appts = localStorage.getItem('omnicura_appointments');
    if (appts) setAppointments(JSON.parse(appts));
    const cal = localStorage.getItem('omnicura_calendar');
    if (cal) {
      const c = JSON.parse(cal);
      setCalendarConnected(true);
      setBusyTimes(c.busy || []);
    }
  }, []);

  useEffect(() => {
    if (user) localStorage.setItem('omnicura_user', JSON.stringify(user));
    else localStorage.removeItem('omnicura_user');
  }, [user]);

  useEffect(() => {
    localStorage.setItem('omnicura_appointments', JSON.stringify(appointments));
  }, [appointments]);

  const suggested = suggestCareType(searchQuery);
  const effectiveType = careType || suggested;

  const filtered = useMemo(() => {
    let list = [...providers];
    if (effectiveType) list = list.filter(p => p.careType === effectiveType);
    if (filters.inNetwork && insurance.provider && insurance.provider !== 'Self-pay (no insurance)' && insurance.provider !== 'Other') {
      list = list.filter(p => (p.acceptedInsurers || []).includes(insurance.provider));
    }
    if (filters.telehealth) list = list.filter(p => p.telehealth);
    if (filters.noDoubleBook) list = list.filter(p => p.doubleBookingDays === 0);
    if (filters.lowCancel) list = list.filter(p => p.cancellationRate < 5);
    if (filters.gender) list = list.filter(p => p.gender === filters.gender);

    list = list.map(p => {
      const isInNetwork = (p.acceptedInsurers || []).includes(insurance.provider) && insurance.provider !== 'Self-pay (no insurance)';
      const status = insurance.networkStatus === 'out-of-network' || !isInNetwork ? 'out-of-network' : 'in-network';
      const est = estimateOOP(insurance, p.baseVisitCost, { networkStatus: status });
      return { ...p, reliability: calcReliability(p), estimate: est, networkStatus: status };
    });

    if (sortBy === 'cost') list.sort((a, b) => a.estimate.exact - b.estimate.exact);
    else if (sortBy === 'soonest') list.sort((a, b) => new Date(a.nextAvailable) - new Date(b.nextAvailable));
    else if (sortBy === 'rating') list.sort((a, b) => b.rating - a.rating);
    else if (sortBy === 'reliability') list.sort((a, b) => b.reliability - a.reliability);
    else list.sort((a, b) => (b.reliability * 0.4 + b.rating * 10) - (a.reliability * 0.4 + a.rating * 10));

    return list.slice(0, 16);
  }, [providers, effectiveType, insurance, filters, sortBy]);

  function handleSignup(e) {
    e.preventDefault();
    if (!authForm.email || !authForm.password || !authForm.name) return alert('Please fill all fields.');
    setUser({ name: authForm.name, email: authForm.email });
    setAuthMode(null);
    setPage('home');
  }

  function handleLogin(e) {
    e.preventDefault();
    const saved = localStorage.getItem('omnicura_user');
    if (saved) {
      const u = JSON.parse(saved);
      if (u.email === authForm.email) {
        setUser(u);
        setAuthMode(null);
        setPage('home');
        return;
      }
    }
    alert('Demo: no matching account. Please sign up.');
  }

  function logout() {
    setUser(null);
    setPage('home');
  }

  function connectCalendar(type) {
    const busy = generateBusyTimes();
    setBusyTimes(busy);
    setCalendarConnected(true);
    localStorage.setItem('omnicura_calendar', JSON.stringify({ type, busy }));
  }

  function requestAppointment() {
    if (!user) {
      setAuthMode('login');
      return;
    }
    if (!selectedSlot || !selectedDate) return;

    let conflict = null;
    if (calendarConnected) {
      conflict = busyTimes.find(b => b.date === selectedDate && b.time === selectedSlot.time);
    }

    if (conflict) {
      // find alternatives
      const alts = [];
      const daySlots = selected.availability?.[selectedDate] || [];
      for (const s of daySlots) {
        if (s.available && s.time !== selectedSlot.time && alts.length < 3) {
          const hasConflict = busyTimes.some(b => b.date === selectedDate && b.time === s.time);
          if (!hasConflict) alts.push(s);
        }
      }
      setConflictMsg({ title: conflict.title, time: conflict.time });
      setAlternatives(alts);
      return;
    }

    confirmRequest();
  }

  function confirmRequest() {
    const appt = {
      id: Date.now(),
      provider: selected.name,
      specialty: selected.specialty,
      date: selectedDate,
      time: selectedSlot.time,
      status: 'Requested',
      cancellationFee: selected.cancellationFee,
      cancellationRate: selected.cancellationRate,
      created: new Date().toISOString()
    };
    setAppointments(prev => [...prev, appt]);
    setConflictMsg(null);
    setAlternatives([]);
    setSelectedSlot(null);
    setPage('appointments');
  }

  const dates = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date('2026-12-06');
    d.setDate(d.getDate() + i);
    dates.push(d.toISOString().slice(0, 10));
  }

  if (authMode) {
    return (
      <>
        <div className="banner">Demo uses synthetic data. Not medical advice. For emergencies, call 911.</div>
        <div className="app">
          <header><h1 className="logo">OmniCura</h1></header>
          <div className="card auth-form">
            <h2>{authMode === 'signup' ? 'Sign up' : 'Log in'}</h2>
            <p className="disclaimer">Demo account. Do not use a real password.</p>
            <form onSubmit={authMode === 'signup' ? handleSignup : handleLogin}>
              {authMode === 'signup' && (
                <>
                  <label>Name</label>
                  <input value={authForm.name} onChange={e => setAuthForm({ ...authForm, name: e.target.value })} required />
                </>
              )}
              <label>Email</label>
              <input type="email" value={authForm.email} onChange={e => setAuthForm({ ...authForm, email: e.target.value })} required />
              <label>Password</label>
              <input type="password" value={authForm.password} onChange={e => setAuthForm({ ...authForm, password: e.target.value })} required />
              <button className="btn" type="submit" style={{ marginTop: '1rem', width: '100%' }}>
                {authMode === 'signup' ? 'Create demo account' : 'Log in'}
              </button>
            </form>
            <p style={{ textAlign: 'center', marginTop: '1rem' }}>
              <button className="btn-outline" onClick={() => setAuthMode(authMode === 'signup' ? 'login' : 'signup')}>
                {authMode === 'signup' ? 'Already have an account? Log in' : 'Need an account? Sign up'}
              </button>
            </p>
            <button className="btn-secondary" onClick={() => setAuthMode(null)} style={{ marginTop: '0.5rem', width: '100%' }}>Cancel</button>
          </div>
        </div>
      </>
    );
  }

  if (page === 'how') {
    return (
      <>
        <div className="banner">Demo uses synthetic data. Not medical advice.</div>
        <div className="app">
          <header>
            <h1 className="logo">OmniCura</h1>
            <button className="btn-outline" onClick={() => setPage('home')}>Back</button>
          </header>
          <div className="card">
            <h2>How OmniCura works</h2>
            <p>Patients often face surprise costs and unreliable appointments. OmniCura helps you compare estimated out-of-pocket cost and booking reliability before you request an appointment.</p>
            <ul>
              <li><strong>Patients</strong> (free): Search by symptom or specialty, see cost ranges and reliability scores, and request appointments with synthetic data.</li>
              <li><strong>Employers and benefits platforms</strong> (paid): Embed OmniCura to reduce surprise bills and missed care.</li>
            </ul>
            <p className="disclaimer">This is not medical advice. For emergencies, call 911. All data is synthetic.</p>
          </div>
        </div>
      </>
    );
  }

  if (page === 'appointments') {
    return (
      <>
        <div className="banner">Demo uses synthetic data. Not medical advice.</div>
        <div className="app">
          <header>
            <h1 className="logo">OmniCura</h1>
            <div className="header-actions">
              <span className="user-name">{user?.name}</span>
              <button className="btn-outline" onClick={() => setPage('home')}>Home</button>
              <button className="btn-secondary" onClick={logout}>Log out</button>
            </div>
          </header>
          <h2>My appointments</h2>
          {appointments.length === 0 ? (
            <div className="empty">No appointment requests yet.</div>
          ) : (
            appointments.map(a => (
              <div key={a.id} className="card">
                <strong>{a.provider}</strong> · {a.specialty}<br />
                {a.date} at {a.time} · Status: <strong>{a.status}</strong><br />
                <span className="meta">Cancellation fee ${a.cancellationFee} · Cancellation rate {a.cancellationRate}%</span>
              </div>
            ))
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <div className="banner">Demo uses synthetic data. Not medical advice. For emergencies, call 911.</div>
      <div className="app">
        <header>
          <h1 className="logo">OmniCura</h1>
          <div className="header-actions">
            {user ? (
              <>
                <span className="user-name">{user.name}</span>
                <button className="btn-outline" onClick={() => setPage('appointments')}>My appointments</button>
                <button className="btn-secondary" onClick={logout}>Log out</button>
              </>
            ) : (
              <>
                <button className="btn-outline" onClick={() => setAuthMode('login')}>Log in</button>
                <button className="btn" onClick={() => setAuthMode('signup')}>Sign up</button>
              </>
            )}
            <button className="btn-outline" onClick={() => setPage('how')}>How it works</button>
          </div>
        </header>

        <div className="hero">
          <h1>Know the cost. Trust the booking.</h1>
          <p>One place to compare what a visit will cost and how reliable the appointment is, before you book.</p>
          <button className="btn btn-accent" onClick={() => document.getElementById('search-section')?.scrollIntoView({ behavior: 'smooth' })}>Find care</button>
        </div>

        <div className="steps">
          <span className={`step-pill ${step >= 1 ? 'active' : ''}`}>1. Choose care</span>
          <span className={`step-pill ${step >= 2 ? 'active' : ''}`}>2. Add insurance</span>
          <span className={`step-pill ${step >= 3 ? 'active' : ''}`}>3. Compare providers</span>
        </div>

        <div id="search-section" className="card">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px auto', gap: '0.5rem', alignItems: 'end' }}>
            <div>
              <label>What do you need?</label>
              <input
                placeholder="e.g. headache, dermatologist, anxiety…"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && setStep(2)}
              />
              {suggested && <p className="meta">Suggested: <strong>{suggested}</strong></p>}
            </div>
            <div>
              <label>Location</label>
              <input value={location} onChange={e => setLocation(e.target.value)} />
            </div>
            <button className="btn" onClick={() => setStep(2)}>Search</button>
          </div>
          <div style={{ marginTop: '0.75rem' }}>
            <label>Specialty</label>
            <select value={careType} onChange={e => setCareType(e.target.value)}>
              <option value="">Any / from search</option>
              {CARE_TYPES.map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
        </div>

        {step === 2 && (
          <div className="card">
            <h2>Add insurance</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label>Insurance provider</label>
                <select value={insurance.provider} onChange={e => setInsurance({ ...insurance, provider: e.target.value })}>
                  {INSURERS.map(i => <option key={i}>{i}</option>)}
                </select>
              </div>
              <div>
                <label>Network status</label>
                <select value={insurance.networkStatus} onChange={e => setInsurance({ ...insurance, networkStatus: e.target.value })}>
                  <option value="in-network">In-network</option>
                  <option value="out-of-network">Out-of-network</option>
                </select>
              </div>
              <div>
                <label>Plan type</label>
                <select value={insurance.planType} onChange={e => setInsurance({ ...insurance, planType: e.target.value })}>
                  <option>PPO</option><option>HMO</option><option>HDHP</option>
                </select>
              </div>
              <div>
                <label>Deductible ($)</label>
                <input type="number" value={insurance.deductible} onChange={e => setInsurance({ ...insurance, deductible: +e.target.value })} />
              </div>
              <div>
                <label>Deductible met ($)</label>
                <input type="number" value={insurance.deductibleMet} onChange={e => setInsurance({ ...insurance, deductibleMet: +e.target.value })} />
              </div>
              <div>
                <label>Copay ($)</label>
                <input type="number" value={insurance.copay} onChange={e => setInsurance({ ...insurance, copay: +e.target.value })} />
              </div>
              <div>
                <label>Coinsurance (%)</label>
                <input type="number" value={insurance.coinsurance} onChange={e => setInsurance({ ...insurance, coinsurance: +e.target.value })} />
              </div>
              <div>
                <label>OOP max ($)</label>
                <input type="number" value={insurance.oopMax} onChange={e => setInsurance({ ...insurance, oopMax: +e.target.value })} />
              </div>
            </div>
            <p className="meta" style={{ marginTop: '0.75rem' }}>
              Out-of-network uses a higher deductible (2×), higher coinsurance (at least 40%), and no out-of-pocket maximum. Self-pay shows the full synthetic visit cost. Estimate, not a guarantee.
            </p>
            <button className="btn" style={{ marginTop: '1rem' }} onClick={() => setStep(3)}>See providers</button>
          </div>
        )}

        {step === 3 && (
          <>
            <div className="card">
              <h2>Compare providers {effectiveType ? `for ${effectiveType}` : ''}</h2>
              <div className="filters">
                <label>Sort:</label>
                <select value={sortBy} onChange={e => setSortBy(e.target.value)}>
                  <option value="relevance">Best match</option>
                  <option value="cost">Lowest cost</option>
                  <option value="soonest">Soonest</option>
                  <option value="rating">Highest rated</option>
                  <option value="reliability">Highest reliability</option>
                </select>
                <label><input type="checkbox" checked={filters.inNetwork} onChange={e => setFilters({ ...filters, inNetwork: e.target.checked })} /> Prefer in-network</label>
                <label><input type="checkbox" checked={filters.telehealth} onChange={e => setFilters({ ...filters, telehealth: e.target.checked })} /> Telehealth</label>
                <label><input type="checkbox" checked={filters.noDoubleBook} onChange={e => setFilters({ ...filters, noDoubleBook: e.target.checked })} /> No double-booking</label>
                <label><input type="checkbox" checked={filters.lowCancel} onChange={e => setFilters({ ...filters, lowCancel: e.target.checked })} /> Cancellation &lt; 5%</label>
                <label>Gender
                  <select value={filters.gender} onChange={e => setFilters({ ...filters, gender: e.target.value })} style={{ marginLeft: 4, width: 'auto' }}>
                    <option value="">Any</option>
                    <option>Female</option>
                    <option>Male</option>
                    <option>Non-binary</option>
                  </select>
                </label>
              </div>
              <button className="btn-secondary" onClick={() => setStep(2)}>Change insurance</button>
            </div>

            {filtered.length === 0 ? (
              <div className="empty">No providers match your filters.</div>
            ) : (
              <div className="provider-grid">
                {filtered.map(p => (
                  <div key={p.id} className="provider-card" onClick={() => { setSelected(p); setSelectedDate(dates[0]); setSelectedSlot(null); setStep(4); }}>
                    <h3>{p.name}</h3>
                    <div className="meta">{p.specialty} · {p.distance} mi · {p.networkStatus === 'in-network' ? 'In-network' : 'Out-of-network'}</div>
                    <Stars rating={p.rating} /> <span className="meta">({p.reviewCount})</span>
                    <div className="meta">Next: {new Date(p.nextAvailable).toLocaleDateString()}</div>
                    <div className="cost">${p.estimate.low}–${p.estimate.high}</div>
                    <div className="meta">Estimate, not a guarantee.</div>
                    <div>Reliability {p.reliability}/100 {cancelBadge(p.cancellationRate)}</div>
                    <div className="meta">⚠ ${p.cancellationFee} cancel fee · {p.doubleBookingDays} double-book days</div>
                    <label style={{ marginTop: '0.4rem' }}>
                      <input type="checkbox" checked={compareIds.includes(p.id)} onChange={e => { e.stopPropagation(); setCompareIds(prev => prev.includes(p.id) ? prev.filter(x => x !== p.id) : prev.length < 3 ? [...prev, p.id] : prev); }} onClick={e => e.stopPropagation()} /> Compare
                    </label>
                  </div>
                ))}
              </div>
            )}

            {compareIds.length > 0 && (
              <div style={{ position: 'sticky', bottom: 0, background: 'white', padding: '0.75rem', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between' }}>
                <span>{compareIds.length} selected</span>
                <button className="btn" onClick={() => setStep(5)}>Compare</button>
              </div>
            )}
          </>
        )}

        {step === 4 && selected && (
          <div>
            <button className="btn-secondary" onClick={() => setStep(3)}>← Back</button>
            <div className="card" style={{ marginTop: '1rem' }}>
              <h2>{selected.name}</h2>
              <p>{selected.specialty} · {selected.gender} · {selected.distance} mi</p>
              <Stars rating={selected.rating} /> ({selected.reviewCount} reviews)
              <p>{selected.networkStatus === 'in-network' ? '✓ In-network' : 'Out-of-network'} for {insurance.provider}</p>
              <p>{selected.bio}</p>
              <div className="cost">${selected.estimate.low} – ${selected.estimate.high}</div>
              <p><strong>Estimate, not a guarantee.</strong></p>
              <div className="formula" style={{ background: '#f0fdfa', padding: '0.75rem', borderRadius: 8, fontSize: '0.9rem' }}>{selected.estimate.breakdown}</div>
              <p className="meta">Cancellation fee ${selected.cancellationFee} if cancelled under {selected.cancellationPolicyWindow}. Rate: {selected.cancellationRate}%.</p>
            </div>

            <div className="card">
              <h3>Availability (next 14 days)</h3>
              <div className="calendar">
                {dates.map(d => (
                  <button key={d} className={`day-btn ${selectedDate === d ? 'active' : ''}`} onClick={() => { setSelectedDate(d); setSelectedSlot(null); }}>
                    {new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                  </button>
                ))}
              </div>
              {selectedDate && selected.availability?.[selectedDate] && (
                <div className="slots">
                  {selected.availability[selectedDate].map(s => (
                    <div
                      key={s.time}
                      className={`slot ${s.available ? 'available' : 'unavailable'} ${selectedSlot?.time === s.time ? 'selected' : ''}`}
                      onClick={() => s.available && setSelectedSlot(s)}
                    >
                      {s.time}
                    </div>
                  ))}
                </div>
              )}

              {!calendarConnected && user && (
                <div className="disclaimer">
                  Connect your calendar to check conflicts.
                  <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button className="btn-outline" onClick={() => connectCalendar('Google')}>Google Calendar</button>
                    <button className="btn-outline" onClick={() => connectCalendar('Outlook')}>Outlook</button>
                    <button className="btn-outline" onClick={() => connectCalendar('Apple')}>Apple/Other</button>
                  </div>
                  <p className="meta">Demo: calendar is simulated.</p>
                </div>
              )}

              {conflictMsg && (
                <div className="disclaimer" style={{ background: '#fef3c7', borderColor: '#d97706' }}>
                  Conflict: {conflictMsg.title} at {conflictMsg.time}.
                  {alternatives.length > 0 && (
                    <div style={{ marginTop: '0.5rem' }}>
                      Alternatives: {alternatives.map(a => (
                        <button key={a.time} className="btn-outline" style={{ marginRight: 6 }} onClick={() => { setSelectedSlot(a); setConflictMsg(null); }}>
                          {a.time}
                        </button>
                      ))}
                    </div>
                  )}
                  <button className="btn" style={{ marginTop: '0.5rem' }} onClick={confirmRequest}>Continue anyway</button>
                </div>
              )}

              <button className="btn" style={{ marginTop: '1rem' }} disabled={!selectedSlot} onClick={requestAppointment}>
                Request appointment
              </button>
              {!user && <p className="meta">You must log in to request an appointment.</p>}
            </div>
          </div>
        )}

        {step === 5 && (
          <div>
            <button className="btn-secondary" onClick={() => setStep(3)}>← Back</button>
            <h2>Compare</h2>
            <div style={{ overflowX: 'auto' }}>
              <table className="compare-table">
                <thead>
                  <tr><th>Metric</th>{providers.filter(p => compareIds.includes(p.id)).map(p => <th key={p.id}>{p.name}</th>)}</tr>
                </thead>
                <tbody>
                  <tr><td>Specialty</td>{providers.filter(p => compareIds.includes(p.id)).map(p => <td key={p.id}>{p.specialty}</td>)}</tr>
                  <tr><td>Rating</td>{providers.filter(p => compareIds.includes(p.id)).map(p => <td key={p.id}>{p.rating}</td>)}</tr>
                  <tr><td>Est. cost</td>{providers.filter(p => compareIds.includes(p.id)).map(p => {
                    const est = estimateOOP(insurance, p.baseVisitCost);
                    return <td key={p.id}>${est.low}–${est.high}</td>;
                  })}</tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        <footer>OmniCura Demo · Synthetic data only · Not medical advice</footer>
      </div>
    </>
  );
}
