import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../lib/supabase'
import { B } from '../lib/theme'
import Icon from '../components/Icon'
import { caseState, joinedDate } from '../lib/settings'
import { tl, pl } from '../lib/i18n'

const ago = d => {
  const s = Math.max(0, Math.floor((Date.now() - new Date(d)) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 604800) return `${Math.floor(s / 86400)} d ago`
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}
const money = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })
const ACT_ICON = { submission: 'clipboard', family: 'users', document: 'attach', payment: 'wallet', bank: 'bank', case: 'pending', settings: 'settings', agreement: 'agreement', general: 'info' }

const SHADOW = '0 2px 14px rgba(30,125,34,0.07)'

const Card = ({ title, icon, solid, action, onAction, children, style }) => (
  <div style={{ background: B.card, border: `1px solid ${B.border}`, borderRadius: 18, padding: '18px 20px', boxShadow: SHADOW, minWidth: 0, ...style }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
      {solid
        ? <span style={{ width: 28, height: 28, borderRadius: '50%', background: B.green, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={15} /></span>
        : <Icon name={icon} size={22} color={B.green} />}
      <div style={{ fontSize: 16, fontWeight: 800, color: B.text, flex: 1 }}>{title}</div>
      {action && <button onClick={onAction} style={{ background: 'none', border: 'none', color: B.green, fontWeight: 600, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 4 }}>{action}<Icon name="forward" size={14} /></button>}
    </div>
    {children}
  </div>
)

// Soft wave in the corner of a tile
const Wave = ({ color }) => (
  <svg aria-hidden="true" width="150" height="70" viewBox="0 0 150 70" fill="none" style={{ position: 'absolute', right: 0, bottom: 0, pointerEvents: 'none' }}>
    <path d="M0 70 C 40 20, 90 60, 150 8 L150 70 Z" fill={color} opacity="0.16" />
    <path d="M30 70 C 70 36, 110 66, 150 30 L150 70 Z" fill={color} opacity="0.14" />
  </svg>
)

const Tile = ({ icon, label, value, sub, subIcon = 'arrowUp', color, tint, onClick, compact }) => (
  <div className="card-lift" onClick={onClick} style={{
    position: 'relative', overflow: 'hidden', minWidth: 0, cursor: onClick ? 'pointer' : 'default',
    background: `linear-gradient(135deg, ${tint} 0%, transparent 85%), var(--c-card)`,
    border: `1px solid ${B.border}`, borderRadius: 18, padding: compact ? '12px 12px' : '18px 20px', display: 'flex', alignItems: 'center', gap: compact ? 10 : 16, boxShadow: SHADOW,
  }}>
    <Wave color={color} />
    <div style={{ width: compact ? 38 : 56, height: compact ? 38 : 56, borderRadius: '50%', background: tint, color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, position: 'relative' }}><Icon name={icon} size={compact ? 18 : 26} /></div>
    <div style={{ minWidth: 0, position: 'relative' }}>
      <div style={{ fontSize: compact ? 11 : 12.5, fontWeight: 600, color: B.textMid, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
      <div className="num" style={{ fontSize: compact ? 28 : 36, fontWeight: 800, color: B.text, lineHeight: 1.1 }}>{value}</div>
      {sub != null && <div style={{ fontSize: 12.5, color, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>{subIcon && <Icon name={subIcon} size={12} strokeWidth={2.6} />}{sub}</div>}
    </div>
  </div>
)

const Ring = ({ pct, size = 132 }) => {
  const r = size / 2 - 9, c = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }} role="img" aria-label={`${pct}%`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={B.greenLight} strokeWidth="14" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={B.green} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${c * pct / 100} ${c}`} />
      </svg>
      <div className="num" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, fontWeight: 800, color: B.text }}>{pct}%</div>
    </div>
  )
}

const MiniStat = ({ icon, label, value, color, bg, first }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', borderLeft: first ? 'none' : `1px solid ${B.border}`, paddingLeft: first ? 0 : 14, minWidth: 0 }}>
    <span style={{ width: 36, height: 36, borderRadius: '50%', background: bg, color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name={icon} size={17} /></span>
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 11.5, color: B.textMid, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
      <div className="num" style={{ fontSize: 15, fontWeight: 800, color, whiteSpace: 'nowrap' }}>{value}</div>
    </div>
  </div>
)

export default function HomePage({ user, families, allFamilies = [], children, childCounts = {}, rates, monthlyFor, canPayments, canApprovals, canCase, canAdd, transferredCount, isMobile, onNavigate, onView, onAdd }) {
  const [pay, setPay] = useState(null)       // this month's payments
  const [acts, setActs] = useState([])
  const now = new Date()
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const monthName = now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })

  useEffect(() => {
    if (!canPayments) return
    supabase.from('payments').select('family_id,status,amount').eq('period', `${monthKey}-01`).then(({ data }) => setPay(data || []))
  }, [canPayments, monthKey])
  useEffect(() => {
    supabase.from('activity_log').select('*').order('created_at', { ascending: false }).limit(8).then(({ data }) => setActs(data || []))
  }, [])

  const isHeld = f => caseState(f) === 'on_hold'
  const active = families.filter(f => f.status === 'active')
  const held = families.filter(isHeld)
  const pendingApprovals = allFamilies.filter(f => (f.submission_status || 'approved') === 'pending').length
  const returned = allFamilies.filter(f => f.submission_status === 'returned').length

  const payStats = useMemo(() => {
    if (!pay) return null
    const byId = Object.fromEntries(pay.map(p => [p.family_id, p]))
    const elig = active.filter(f => { const j = joinedDate(f); return !j || j.slice(0, 7) <= monthKey })
    let paid = 0, paidAmt = 0, expected = 0, failed = 0
    elig.forEach(f => {
      const p = byId[f.id]; const due = monthlyFor(rates, childCounts[f.id] || 0)
      expected += due
      if (p?.status === 'paid' && !isHeld(f)) { paid++; paidAmt += Number(p.amount ?? due) }
      else if (p?.status === 'failed') failed++
    })
    return { total: elig.length, paid, unpaid: elig.length - paid, paidAmt, expected, failed, pct: elig.length ? Math.round(paid / elig.length * 100) : 0 }
  }, [pay, active, rates, childCounts]) // eslint-disable-line react-hooks/exhaustive-deps

  const missingBank = active.filter(f => !f.bank || !f.account_number).length
  const byProject = ['OVC', 'HF'].map(p => ({ k: p, n: families.filter(f => f.project === p).length }))
  const branches = useMemo(() => {
    const m = {}; families.filter(f => f.project === 'HF').forEach(f => { const b = f.branch || '—'; m[b] = (m[b] || 0) + 1 })
    return Object.entries(m).sort((a, b) => b[1] - a[1])
  }, [families])
  const maxBranch = Math.max(1, ...branches.map(b => b[1]))
  const recent = [...families].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5)
  const hour = now.getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const first = (user?.full_name || '').split(' ')[0]

  const attention = [
    canApprovals && pendingApprovals > 0 && { icon: 'approve', text: tl('{pendingApprovals} registration{x} waiting for approval', { "pendingApprovals": pendingApprovals, "x": pl(pendingApprovals > 1 ? 's' : '') }), go: 'approvals' },
    canApprovals && returned > 0 && { icon: 'reject', text: tl('{returned} submission{x} returned to collectors', { "returned": returned, "x": pl(returned > 1 ? 's' : '') }), go: 'approvals' },
    canPayments && payStats && payStats.unpaid > 0 && { icon: 'clock', text: tl('{unpaid} beneficiar{x} unpaid for {monthName}', { "unpaid": payStats.unpaid, "x": pl(payStats.unpaid > 1 ? 'ies' : 'y'), "monthName": monthName }), go: 'payments' },
    canPayments && payStats && payStats.failed > 0 && { icon: 'alert', text: tl('{failed} failed payment{x} to follow up', { "failed": payStats.failed, "x": pl(payStats.failed > 1 ? 's' : '') }), go: 'payments' },
    canCase && held.length > 0 && { icon: 'pending', text: tl('{length} famil{x} on hold', { "length": held.length, "x": pl(held.length > 1 ? 'ies' : 'y') }), go: 'families' },
    missingBank > 0 && { icon: 'bank', text: tl('{missingBank} active beneficiar{x} no bank account on file', { "missingBank": missingBank, "x": pl(missingBank > 1 ? 'ies have' : 'y has') }), go: 'families' },
  ].filter(Boolean)

  const heldN = canCase ? held.length : families.filter(f => f.status === 'pending').length
  const childrenSupported = Object.values(childCounts).reduce((x, y) => x + y, 0)
  const cleanMsg = a => (a.actor_name && a.message?.startsWith(a.actor_name)) ? a.message.slice(a.actor_name.length).trim() : a.message
  const gap = isMobile ? 12 : 18
  const btnBase = { borderRadius: 12, padding: '0 18px', minHeight: 44, fontWeight: 700, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', gap: 8, alignItems: 'center', whiteSpace: 'nowrap' }

  return (
    <div style={{ padding: isMobile ? '14px 12px 28px' : '22px 24px 36px', maxWidth: 1240, margin: '0 auto' }}>
      {/* Hero */}
      <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 20, border: `1px solid ${B.border}`, background: B.card, boxShadow: SHADOW, marginBottom: gap, minHeight: isMobile ? 0 : 190 }}>
        <div className="hero-photo" aria-hidden="true" style={isMobile
          ? { height: 120, backgroundPosition: 'center 24%' }
          : { position: 'absolute', top: 0, right: 0, bottom: 0, width: '80%', backgroundPosition: 'center 22%' }} />
        {!isMobile && <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, var(--c-card) 0%, var(--c-card) 26%, transparent 58%)' }} />}
        <div style={{ position: 'relative', padding: isMobile ? '16px' : '30px 32px', maxWidth: isMobile ? 'none' : '48%' }}>
          <h1 style={{ margin: 0, fontSize: isMobile ? 24 : 32, fontWeight: 800, color: B.text, lineHeight: 1.15 }}>{greet}{first ? tl(', {first}', { "first": first }) : ''}</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14.5, color: B.textMid, marginTop: 8 }}><Icon name="calendar" size={16} color={B.green} />{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <div style={{ fontSize: isMobile ? 15 : 18, fontStyle: 'italic', color: B.text, marginTop: isMobile ? 10 : 18 }}>{tl('Together for a brighter future')}</div>
          <div style={{ width: 56, height: 3, borderRadius: 2, background: B.gold, marginTop: 6 }} />
        </div>
        <div style={isMobile ? { position: 'relative', display: 'flex', gap: 8, padding: '0 16px 16px', flexWrap: 'wrap' } : { position: 'absolute', top: 20, right: 22, display: 'flex', gap: 10 }}>
          {canAdd && <button className="btn" onClick={onAdd} style={{ ...btnBase, background: B.sidebar, color: '#fff', border: 'none' }}><Icon name="userPlus" size={16} />{tl('Add family')}</button>}
          <button className="btn" onClick={() => onNavigate('families')} style={{ ...btnBase, background: B.card, color: B.text, border: `1px solid ${B.border}` }}>{tl('All families')}<Icon name="forward" size={15} /></button>
        </div>
      </div>

      {/* Tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)', gap, marginBottom: gap }}>
        <Tile compact={isMobile} icon="users" label={tl('Families')} value={families.length} sub={`${active.length} active`} color="#2e9e33" tint="rgba(46,158,51,0.14)" onClick={() => onNavigate('families')} />
        <Tile compact={isMobile} icon="child" label={tl('Children')} value={children.length} sub={`${childrenSupported} supported`} color="#3b82f6" tint="rgba(59,130,246,0.14)" />
        <Tile compact={isMobile} icon="pending" label={canCase ? tl('On hold') : tl('Pending')} value={heldN} sub={canCase && transferredCount != null ? `${transferredCount} transferred out` : undefined} color="#e8741a" tint="rgba(245,140,30,0.16)" />
        {canApprovals
          ? <Tile compact={isMobile} icon="approve" label={tl('Awaiting approval')} value={pendingApprovals} sub={pendingApprovals ? 'needs review' : 'all clear'} subIcon={pendingApprovals ? 'arrowUp' : 'done'} color="#2e9e33" tint="rgba(46,158,51,0.14)" onClick={() => onNavigate('approvals')} />
          : <Tile compact={isMobile} icon="bank" label={tl('No bank account')} value={missingBank} color="#c87d00" tint="rgba(245,168,0,0.16)" subIcon={null} />}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'minmax(0, 1.45fr) minmax(0, 1fr)', gap, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap }}>
          {canPayments && (
            <Card title={tl('Payments — {monthName}', { "monthName": monthName })} icon="wallet" action={tl('View Details')} onAction={() => onNavigate('payments')}>
              {!payStats ? <div style={{ color: B.textLight, fontSize: 13 }}>{tl('Loading…')}</div> : (
                <div style={{ display: 'flex', gap: 22, alignItems: 'center', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
                  <Ring pct={payStats.pct} size={isMobile ? 112 : 132} />
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ fontSize: 18, color: B.textMid, marginBottom: 8 }}><b className="num" style={{ color: B.text, fontSize: 22, fontWeight: 800 }}>{payStats.paid}</b> {tl('of {total} paid', { "total": payStats.total })}</div>
                    <div style={{ height: 12, background: B.greenLight, borderRadius: 6, overflow: 'hidden', marginBottom: 16 }}>
                      <div style={{ width: `${payStats.pct}%`, height: '100%', background: B.green, borderRadius: 6 }} />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.3fr 1.3fr 0.8fr', gap: isMobile ? 12 : 0 }}>
                      <MiniStat first icon="receipt" label={tl('Paid')} value={`ETB ${money(payStats.paidAmt)}`} color={B.green} bg={B.greenLight} />
                      <MiniStat icon="clock" label={tl('Outstanding')} value={`ETB ${money(Math.max(payStats.expected - payStats.paidAmt, 0))}`} color={B.orange} bg="rgba(245,140,30,0.14)" />
                      <MiniStat icon="file" label={tl('Unpaid')} value={payStats.unpaid} color={B.text} bg={B.neutralBg} />
                    </div>
                  </div>
                </div>
              )}
            </Card>
          )}
          <Card title={tl('Recent activity')} icon="clock" solid>
            {acts.length === 0 ? <div style={{ color: B.textLight, fontSize: 13 }}>{tl('No activity yet.')}</div> : acts.map((a, i) => (
              <div key={a.id} style={{ display: 'flex', gap: 12, padding: '11px 0', borderTop: i ? `1px solid ${B.border}` : 'none', alignItems: 'center' }}>
                <span style={{ color: B.green, display: 'flex' }}><Icon name={ACT_ICON[a.category] || 'info'} size={18} /></span>
                <div style={{ flex: 1, minWidth: 0, fontSize: 14, color: B.text, lineHeight: 1.4 }}><b style={{ fontWeight: 800 }}>{a.actor_name}</b> {cleanMsg(a)}</div>
                <div style={{ fontSize: 12.5, color: B.textMid, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ width: 7, height: 7, borderRadius: '50%', background: B.green }} />{ago(a.created_at)}</div>
              </div>
            ))}
          </Card>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap }}>
          <div style={{ background: `linear-gradient(180deg, ${B.goldLight}, var(--c-card))`, border: `1px solid ${B.goldBorder}`, borderRadius: 18, padding: '18px 20px', boxShadow: SHADOW }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <Icon name="alert" size={24} color={B.gold} />
              <div style={{ fontSize: 16, fontWeight: 800, color: B.text }}>{tl('Needs attention')}</div>
            </div>
            {attention.length === 0
              ? <div style={{ color: B.textMid, fontSize: 14 }}>{tl('Nothing urgent right now.')}</div>
              : attention.map((a, i) => (
                <button key={i} onClick={() => onNavigate(a.go)} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', background: B.card, border: `1px solid ${B.border}`, borderRadius: 12, padding: '11px 14px', marginBottom: i < attention.length - 1 ? 8 : 0, cursor: 'pointer', fontFamily: 'inherit', color: B.text, fontSize: 14 }}>
                  <span style={{ color: B.orange, display: 'flex' }}><Icon name={a.icon} size={19} /></span><span style={{ flex: 1 }}>{a.text}</span><Icon name="chevron" size={16} color={B.textMid} />
                </button>
              ))}
          </div>

          <Card title={tl('By project')} icon="chart" action={tl('Projects')} onAction={() => onNavigate('projects')}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: branches.length ? 16 : 0 }}>
              {byProject.map(p => (
                <div key={p.k} style={{ background: B.greenLight, borderRadius: 14, padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div><div style={{ fontSize: 13, fontWeight: 600, color: B.textMid }}>{p.k}</div><div className="num" style={{ fontSize: 26, fontWeight: 800, color: B.green, lineHeight: 1.1 }}>{p.n}</div></div>
                  <Icon name="users" size={24} color={B.green} />
                </div>
              ))}
            </div>
            {branches.map(([b, n]) => (
              <div key={b} style={{ marginBottom: 9 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: B.text, marginBottom: 4 }}><span>{tl('HF ·')}{' '}{b}</span><b className="num">{n}</b></div>
                <div style={{ height: 6, background: B.greenLight, borderRadius: 3 }}><div style={{ width: `${n / maxBranch * 100}%`, height: '100%', background: B.green, borderRadius: 3 }} /></div>
              </div>
            ))}
          </Card>

          <Card title={tl('Recently registered')} icon="userPlus" action={tl('View All')} onAction={() => onNavigate('families')}>
            {recent.map((f, i) => (
              <button key={f.id} className="row-btn" onClick={() => onView(f)} style={{ display: 'flex', alignItems: 'center', width: '100%', gap: 8, background: 'none', border: 'none', borderTop: i ? `1px solid ${B.border}` : 'none', padding: '10px 4px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left' }}>
                <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: B.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.mother_name}</span>
                <span style={{ fontSize: 12.5, color: B.textMid }}>{f.family_code}</span>
              </button>
            ))}
          </Card>
        </div>
      </div>
    </div>
  )
}
