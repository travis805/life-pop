import React, { useEffect, useMemo, useState } from 'react'
import { api } from './api.js'
import { n0, pct, dateLabel, dateShort, graderColor, signed, pts } from './format.js'
import { Section, Hero, downloadCsv } from './ui.jsx'

const cls = n => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat')
const Delta = ({ n }) => <span className={'delta ' + cls(n)}>{signed(n)}</span>
const GraderName = ({ g }) => <><i className="dot-i" style={{ background: graderColor(g) }} />{g}</>
const period = g => `${dateShort(g.prev_date)} → ${dateShort(g.latest_date)}`

/** Fetches /api/changes once and shares it with whoever asks (teaser and tab). */
let pending = null
export function useChanges() {
  const [state, setState] = useState({ data: null, err: null })
  useEffect(() => {
    let live = true
    pending ||= api.changes().catch(e => { pending = null; throw e })
    pending.then(data => live && setState({ data, err: null })).catch(e => live && setState({ data: null, err: e.message }))
    return () => { live = false }
  }, [])
  return state
}

const EMPTY = 'The first month over month comparison arrives with the next monthly refresh.'

// ---------- Population tab teaser ----------
export function ChangesTeaser({ onSeeAll }) {
  const { data } = useChanges()
  if (!data) return null
  const line = data.previous
    ? [...data.graders].filter(g => g.delta !== 0).sort((a, b) => b.delta - a.delta).map(g => `${g.grader} ${signed(g.delta)}`).join(', ')
    : ''
  return (
    <Section title="What changed" className="changes">
      <p className="teaser">
        {data.previous ? (line ? <><strong>{line}</strong> since last pull.</> : 'No new graded copies since last pull.') : EMPTY}
        {data.previous && <> <button className="more inline" onClick={onSeeAll}>See all changes</button></>}
      </p>
    </Section>
  )
}

// ---------- pieces ----------
function Heroes({ t }) {
  const gd = t.gems - t.prev_gems
  return (
    <div className="hero hero4">
      <Hero label="Total graded" value={n0(t.total)} sub={<>was {n0(t.prev_total)} · <Delta n={t.total - t.prev_total} /></>} />
      <Hero label="Gems" value={n0(t.gems)} sub={<>was {n0(t.prev_gems)} · <Delta n={gd} /></>} />
      <Hero
        label="Overall gem rate"
        value={pct(t.gem_rate)}
        sub={<>was {pct(t.prev_gem_rate)} · <span className={'delta ' + cls((t.gem_rate ?? 0) - (t.prev_gem_rate ?? 0))}>{pts(t.prev_gem_rate, t.gem_rate)}</span></>}
        extra="authentic-only slabs excluded"
      />
      <Hero label="Taclaco slabs" value={n0(t.taclaco)} sub={`${pct(t.taclaco_share)} of all graded copies`} />
    </div>
  )
}

function GraderTable({ data }) {
  return (
    <div className="table-wrap">
      <table className="data changes-table">
        <thead>
          <tr>
            <th className="stickycol">Grader</th><th>Period</th>
            <th className="num">Graded</th><th className="num">Change</th>
            <th className="num">Gems</th><th className="num">Gem rate</th>
          </tr>
        </thead>
        <tbody>
          {data.graders.map(g => (
            <tr key={g.grader}>
              <td className="stickycol strong"><GraderName g={g.grader} /></td>
              <td className="muted" title={`${dateLabel(g.prev_date)} to ${dateLabel(g.latest_date)}`}>{period(g)}</td>
              <td className="num">{n0(g.prev_total)} → <span className="strong">{n0(g.total)}</span></td>
              <td className="num"><Delta n={g.delta} /></td>
              <td className="num">{n0(g.prev_gems)} → <span className="strong">{n0(g.gems)}</span> <Delta n={g.gem_delta} /></td>
              <td className="num">{pct(g.prev_gem_rate)} → <span className="strong">{pct(g.gem_rate)}</span></td>
            </tr>
          ))}
          {data.unpaired.map(u => (
            <tr key={u.grader} className="muted-row">
              <td className="stickycol strong"><GraderName g={u.grader} /></td>
              <td colSpan={5}>Not refreshed since {dateShort(u.as_of)} ({n0(u.total)} graded)</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SetChanges({ sets }) {
  if (!sets.length) return <p className="note">No set changed.</p>
  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr><th className="stickycol">Set</th><th className="num">Graded</th><th className="num">Change</th><th className="num">Gem change</th></tr>
        </thead>
        <tbody>
          {sets.map(s => {
            const parts = Object.entries(s.by_grader).filter(([, v]) => v.delta !== 0 || v.gem_delta !== 0).sort((a, b) => b[1].delta - a[1].delta)
            return (
              <tr key={s.set_id}>
                <td className="stickycol card-cell">
                  <span className="strong">{s.name}</span>
                  <span className="cell-sub" title={parts.map(([g, v]) => `${g} ${signed(v.delta)} graded, ${signed(v.gem_delta)} gems`).join('; ')}>
                    {parts.map(([g, v]) => `${g} ${signed(v.delta)}`).join(', ')}
                  </span>
                </td>
                <td className="num">{n0(s.prev)} → <span className="strong">{n0(s.now)}</span></td>
                <td className="num"><Delta n={s.delta} /></td>
                <td className="num"><Delta n={s.gem_delta} /></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ChangeList({ title, hint, rows, right, onOpen }) {
  return (
    <div>
      <h3>{title}<span> {hint}</span></h3>
      <ul className="rare-list">
        {rows.length ? rows.map(c => (
          <li key={c.card_id}>
            <button className="linkish" onClick={() => onOpen(c.card_id)}>
              <span className="strong">{c.name}</span>
              <span className="muted"> #{c.number} {c.variant} · {c.set}</span>
            </button>
            <span className="rare-right tabnum">{right(c)}</span>
          </li>
        )) : <li className="muted">None this month.</li>}
      </ul>
    </div>
  )
}

function AllChanged({ data, onOpen }) {
  const [grader, setGrader] = useState('')
  const [sort, setSort] = useState({ key: 'change', dir: 'desc' })
  const codes = data.graders.map(g => g.grader)

  const rows = useMemo(() => {
    const out = []
    for (const c of data.cards) {
      const use = grader ? [[grader, c.graders[grader]]].filter(([, v]) => v) : Object.entries(c.graders)
      let prev = 0, now = 0, pg = 0, g = 0
      const parts = []
      for (const [code, v] of use) {
        prev += v.prev; now += v.now; pg += v.prev_gems; g += v.gems
        if (v.now !== v.prev) parts.push([code, v.now - v.prev])
        else if (v.gems !== v.prev_gems) parts.push([code, 0, v.gems - v.prev_gems])
      }
      if (now === prev && g === pg) continue
      parts.sort((a, b) => b[1] - a[1])
      out.push({ ...c, prev, now, delta: now - prev, prev_gems: pg, gems: g, gem_delta: g - pg, parts })
    }
    return out
  }, [data, grader])

  const sorted = useMemo(() => {
    const out = [...rows]
    out.sort((a, b) => {
      const c = sort.key === 'name' ? a.name.localeCompare(b.name) : (a.delta - b.delta) || (a.gem_delta - b.gem_delta)
      return (sort.dir === 'asc' ? c : -c) || a.name.localeCompare(b.name) || a.card_id - b.card_id
    })
    return out
  }, [rows, sort])

  const click = key => setSort(s => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }))
  const th = (key, label, extra = '') => (
    <th className={extra} aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button onClick={() => click(key)}>{label}<span className="arrow">{sort.key === key ? (sort.dir === 'asc' ? '▲' : '▼') : ''}</span></button>
    </th>
  )
  const label = p => `${p[0]} ${p[1] ? signed(p[1]) : signed(p[2]) + ' gem' + (Math.abs(p[2]) === 1 ? '' : 's')}`

  const download = () => {
    const who = grader || 'All graders'
    const lines = [['Set', 'Number', 'Card', 'Variant', 'Change by grader', `${who} graded before`, `${who} graded now`, 'Graded change', `${who} gems before`, `${who} gems now`, 'Gem change']]
    for (const r of sorted) lines.push([r.set, r.number, r.name, r.variant, r.parts.map(label).join('; '), r.prev, r.now, r.delta, r.prev_gems, r.gems, r.gem_delta])
    downloadCsv(`life-tcg-graded-changes-${data.latest || 'latest'}.csv`, lines)
  }

  return (
    <Section title="All changed cards" hint="Every card whose graded or gem count changed. Click a row for the card detail.">
      <div className="filters">
        <select value={grader} onChange={e => setGrader(e.target.value)} aria-label="Filter by grader">
          <option value="">All graders</option>
          {codes.map(g => <option key={g} value={g}>{g}</option>)}
        </select>
        <span className="count">{n0(sorted.length)} cards</span>
        <button className="more inline" onClick={download} disabled={!sorted.length}>Download CSV</button>
      </div>
      <div className="table-wrap">
        <table className="data cards">
          <thead>
            <tr>
              {th('name', 'Card', 'stickycol')}
              <th>{grader ? grader + ' change' : 'Change by grader'}</th>
              {th('change', (grader ? grader + ' ' : '') + 'graded', 'num')}
              <th className="num">{grader ? grader + ' ' : ''}gems</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(r => (
              <tr key={r.card_id} tabIndex={0} onClick={() => onOpen(r.card_id)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(r.card_id))}>
                <td className="stickycol card-cell">
                  <span className="strong">{r.name}</span>
                  <span className="cell-sub">#{r.number} {r.variant} · {r.set}</span>
                </td>
                <td>{r.parts.map(p => label(p)).join(', ')}</td>
                <td className="num">{n0(r.prev)} → <span className="strong">{n0(r.now)}</span> <Delta n={r.delta} /></td>
                <td className="num">{n0(r.prev_gems)} → <span className="strong">{n0(r.gems)}</span> <Delta n={r.gem_delta} /></td>
              </tr>
            ))}
            {sorted.length === 0 && <tr><td colSpan={4} className="empty">No cards changed.</td></tr>}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

// ---------- the tab ----------
export default function ChangesPage({ stream, onOpen }) {
  const { data, err } = useChanges()
  if (err) return <p className="error">Could not load changes: {err}</p>
  if (!data) return <p className="note">Loading...</p>
  if (!data.previous) return <Section title="Changes" className="changes"><p className="note">{EMPTY}</p></Section>
  const t = data.totals
  const dates = [...new Set(data.graders.map(g => `${g.prev_date}|${g.latest_date}`))]
  const sub = dates.length === 1
    ? `Change from ${dateLabel(data.previous)} to ${dateLabel(data.latest)}.`
    : 'Each grader compared with its own previous pull (dates in the table).'
  return (
    <>
      <p className="hint changes-lede">{sub} Graders not refreshed yet count the same on both sides.</p>
      <Heroes t={t} />
      <Section title="By grader">
        <GraderTable data={data} />
      </Section>
      <Section title="By set" hint="Paired graders only. The line under each set shows which graders added copies.">
        <SetChanges sets={data.sets} />
      </Section>
      <Section title="Highlights" className="changes">
        <div className="rare-grid changes-grid">
          <ChangeList title="Biggest movers" hint="most new graded copies" rows={data.movers} onOpen={onOpen} right={c => `${signed(c.delta)} (${n0(c.prev)} → ${n0(c.now)})`} />
          <ChangeList title="New gems" hint="most new gem copies" rows={data.new_gems} onOpen={onOpen} right={c => `${signed(c.gem_delta)} (${n0(c.prev_gems)} → ${n0(c.gems)})`} />
        </div>
        <div className="changes-new">
          <ChangeList title="Newly graded" hint="never graded by these graders before" rows={data.newly_graded} onOpen={onOpen} right={c => `${n0(c.now)} graded`} />
        </div>
      </Section>
      {!stream && <AllChanged data={data} onOpen={onOpen} />}
    </>
  )
}
