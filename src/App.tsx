import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Pulse,
  ArrowCounterClockwise,
  CalendarCheck,
  Check,
  ClipboardText,
  Drop,
  Flask,
  Footprints,
  GearSix,
  Globe,
  Heartbeat,
  Pause,
  Pill,
  Play,
  Stop,
  Wind,
  X,
} from '@phosphor-icons/react'
import { detectLang, useDict, type Lang } from './i18n'

type View = 'overview' | 'records' | 'appointments' | 'medications' | 'lab' | 'settings'
type ApptStatus = 'upcoming' | 'confirmed' | 'cancelled'

interface Persisted {
  water: number
  medsTaken: Record<string, boolean>
  apptStatus: Record<string, ApptStatus>
  sessionsToday: number
}

const STORE_KEY = 'carevo-state-v1'
const TOTAL_BREATHS = 5
const PHASE_SECONDS = 4

const DEFAULTS: Persisted = {
  water: 3,
  medsTaken: {},
  apptStatus: {},
  sessionsToday: 0,
}

function loadState(): Persisted {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (!raw) return DEFAULTS
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Persisted>) }
  } catch {
    return DEFAULTS
  }
}

interface Appointment {
  id: string
  doctor: string
  typeKey: string
  date: string
  time: string
}

const APPOINTMENTS: Appointment[] = [
  { id: 'a1', doctor: 'Dr. Sarah Ahmed', typeKey: 'appointments.typeCheckup', date: '19 Nov', time: '10:30' },
  { id: 'a2', doctor: 'Dr. Omar Khalid', typeKey: 'appointments.typeFollowUp', date: '21 Nov', time: '14:00' },
  { id: 'a3', doctor: 'Dr. Lina Hassan', typeKey: 'appointments.typeConsultation', date: '25 Nov', time: '09:15' },
]

interface Med {
  id: string
  name: string
  dose: string
  freqKey: string
  time: string
}

const MEDS: Med[] = [
  { id: 'm1', name: 'Metformin', dose: '500 mg', freqKey: 'medications.morning', time: '08:00' },
  { id: 'm2', name: 'Vitamin D', dose: '1000 IU', freqKey: 'medications.morning', time: '08:00' },
  { id: 'm3', name: 'Lisinopril', dose: '10 mg', freqKey: 'medications.evening', time: '20:00' },
  { id: 'm4', name: 'Omega-3', dose: '1000 mg', freqKey: 'medications.withDinner', time: '19:30' },
]

interface RecordItem {
  id: string
  titleKey: string
  detailsKey: string
  date: string
  doctor: string
}

const RECORDS: RecordItem[] = [
  { id: 'r1', titleKey: 'records.labTitle', detailsKey: 'records.labDetails', date: '12 Nov', doctor: 'Dr. Sarah Ahmed' },
  { id: 'r2', titleKey: 'records.visitTitle', detailsKey: 'records.visitDetails', date: '28 Oct', doctor: 'Dr. Sarah Ahmed' },
  { id: 'r3', titleKey: 'records.xrayTitle', detailsKey: 'records.xrayDetails', date: '15 Sep', doctor: 'City General Hospital' },
]

interface LabRow {
  id: string
  nameKey: string
  value: string
  range: string
  status: 'normal' | 'low' | 'high'
}

const LAB_ROWS: LabRow[] = [
  { id: 'l1', nameKey: 'lab.hemoglobin', value: '14.2 g/dL', range: '12–16 g/dL', status: 'normal' },
  { id: 'l2', nameKey: 'lab.glucose', value: '92 mg/dL', range: '70–99 mg/dL', status: 'normal' },
  { id: 'l3', nameKey: 'lab.cholesterol', value: '185 mg/dL', range: 'below 200 mg/dL', status: 'normal' },
  { id: 'l4', nameKey: 'lab.vitaminD', value: '28 ng/mL', range: '30–100 ng/mL', status: 'low' },
]

const ECG_BEAT =
  'M0 40 L55 40 L70 36 L85 40 L105 40 L113 44 L121 40 L128 40 L134 12 L142 68 L149 40 L168 40 L183 32 L203 40 L300 40'

interface BreathState {
  running: boolean
  paused: boolean
  phase: 'in' | 'out'
  elapsed: number
  count: number
  done: boolean
}

const BREATH_IDLE: BreathState = { running: false, paused: false, phase: 'in', elapsed: 0, count: 0, done: false }

function Ring({
  size,
  stroke,
  value,
  max,
  color,
  children,
}: {
  size: number
  stroke: number
  value: number
  max: number
  color: string
  children: ReactNode
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const frac = Math.min(1, Math.max(0, value / max))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E5E7EB" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 1s ease-out' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => detectLang())
  const { t } = useDict(lang)
  const [view, setView] = useState<View>('overview')
  const [state, setState] = useState<Persisted>(loadState)
  const [pulse, setPulse] = useState(64)
  const [breath, setBreath] = useState<BreathState>(BREATH_IDLE)
  const [openRecord, setOpenRecord] = useState<string | null>(null)
  const [resetNote, setResetNote] = useState(false)
  const sessionCounted = useRef(false)

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state))
    } catch {
      // storage unavailable
    }
  }, [state])

  useEffect(() => {
    try {
      localStorage.setItem('carevo-lang', lang)
    } catch {
      // storage unavailable
    }
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])

  // Live pulse: fluctuates slightly between 62 and 66 bpm
  useEffect(() => {
    const id = setInterval(() => {
      setPulse((p) => {
        const delta = [-1, 0, 1][Math.floor(Math.random() * 3)]
        return Math.min(66, Math.max(62, p + delta))
      })
    }, 2000)
    return () => clearInterval(id)
  }, [])

  // Breathing session ticker: 4 seconds per phase, 5 breaths
  useEffect(() => {
    if (!breath.running || breath.paused) return
    const id = setTimeout(() => {
      setBreath((b) => {
        if (b.elapsed + 1 < PHASE_SECONDS) return { ...b, elapsed: b.elapsed + 1 }
        if (b.phase === 'in') return { ...b, phase: 'out', elapsed: 0 }
        const next = b.count + 1
        if (next >= TOTAL_BREATHS) {
          return { running: false, paused: false, phase: 'in', elapsed: 0, count: TOTAL_BREATHS, done: true }
        }
        return { ...b, phase: 'in', elapsed: 0, count: next }
      })
    }, 1000)
    return () => clearTimeout(id)
  }, [breath])

  // Count a completed session once
  useEffect(() => {
    if (breath.done && !sessionCounted.current) {
      sessionCounted.current = true
      setState((s) => ({ ...s, sessionsToday: s.sessionsToday + 1 }))
    }
  }, [breath.done])

  const update = (patch: Partial<Persisted>) => setState((s) => ({ ...s, ...patch }))

  const dateStr = useMemo(
    () =>
      new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).format(new Date()),
    [lang],
  )

  const toggleLang = () => setLang((l) => (l === 'en' ? 'ar' : 'en'))

  const startBreathing = () => {
    sessionCounted.current = false
    setBreath({ running: true, paused: false, phase: 'in', elapsed: 0, count: 0, done: false })
  }
  const stopBreathing = () => setBreath(BREATH_IDLE)

  const apptStatus = (id: string): ApptStatus => state.apptStatus[id] ?? 'upcoming'
  const setApptStatus = (id: string, status: ApptStatus) =>
    update({ apptStatus: { ...state.apptStatus, [id]: status } })

  const nextAppt = APPOINTMENTS.find((a) => apptStatus(a.id) !== 'cancelled') ?? APPOINTMENTS[0]
  const medsTakenCount = MEDS.filter((m) => state.medsTaken[m.id]).length
  const stepsPct = Math.round((2140 / 9000) * 100)

  const navItems: { id: View; icon: typeof Pulse; label: string }[] = [
    { id: 'overview', icon: Pulse, label: t('nav.overview') },
    { id: 'records', icon: ClipboardText, label: t('nav.records') },
    { id: 'appointments', icon: CalendarCheck, label: t('nav.appointments') },
    { id: 'medications', icon: Pill, label: t('nav.medications') },
    { id: 'lab', icon: Flask, label: t('nav.lab') },
    { id: 'settings', icon: GearSix, label: t('nav.settings') },
  ]

  const statusBadge = (status: ApptStatus) => {
    if (status === 'confirmed')
      return (
        <span className="rounded-full bg-[#ECFCCB] px-2.5 py-1 text-[11px] font-bold text-[#3F6212]">
          {t('appointments.confirmed')}
        </span>
      )
    if (status === 'cancelled')
      return (
        <span className="rounded-full bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-bold text-[#991B1B]">
          {t('appointments.cancelled')}
        </span>
      )
    return (
      <span className="rounded-full bg-[#F3F4F6] px-2.5 py-1 text-[11px] font-bold text-[#4B5563]">
        {t('appointments.upcoming')}
      </span>
    )
  }

  const appointmentCard = (a: Appointment) => {
    const status = apptStatus(a.id)
    return (
      <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ECFCCB] text-[#3F6212]">
          <CalendarCheck size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-[#111827]">{a.doctor}</p>
          <p className="text-sm text-[#6B7280]">
            {t(a.typeKey)} · {a.date} · {a.time}
          </p>
        </div>
        {statusBadge(status)}
        <div className="flex gap-2">
          {status !== 'confirmed' && (
            <button
              onClick={() => setApptStatus(a.id, 'confirmed')}
              className="flex items-center gap-1 rounded-full bg-[#84CC16] px-3.5 py-2 text-xs font-bold text-[#111827]"
            >
              <Check size={14} weight="bold" /> {t('appointments.confirm')}
            </button>
          )}
          {status !== 'cancelled' && (
            <button
              onClick={() => setApptStatus(a.id, 'cancelled')}
              className="flex items-center gap-1 rounded-full bg-[#F3F4F6] px-3.5 py-2 text-xs font-bold text-[#991B1B]"
            >
              <X size={14} weight="bold" /> {t('appointments.cancel')}
            </button>
          )}
          {status === 'cancelled' && (
            <button
              onClick={() => setApptStatus(a.id, 'upcoming')}
              className="flex items-center gap-1 rounded-full bg-[#111827] px-3.5 py-2 text-xs font-bold text-white"
            >
              <ArrowCounterClockwise size={14} weight="bold" /> {t('appointments.rebook')}
            </button>
          )}
        </div>
      </div>
    )
  }

  const medicationRow = (m: Med) => {
    const taken = !!state.medsTaken[m.id]
    return (
      <div key={m.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4">
        <span
          className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
            taken ? 'bg-[#ECFCCB] text-[#3F6212]' : 'bg-[#F3F4F6] text-[#4B5563]'
          }`}
        >
          <Pill size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`font-bold text-[#111827] ${taken ? 'line-through opacity-60' : ''}`}>{m.name}</p>
          <p className="text-sm text-[#6B7280]">
            {t('medications.dose')}: {m.dose} · {t(m.freqKey)} · {m.time}
          </p>
        </div>
        <button
          onClick={() => update({ medsTaken: { ...state.medsTaken, [m.id]: !taken } })}
          className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold ${
            taken ? 'bg-[#ECFCCB] text-[#3F6212]' : 'bg-[#111827] text-white'
          }`}
        >
          {taken && <Check size={14} weight="bold" />}
          {taken ? t('medications.taken') : t('medications.markTaken')}
        </button>
      </div>
    )
  }

  const waterCard = (
    <section className="rounded-3xl bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold text-[#111827]">
          <Drop size={20} className="text-[#84CC16]" weight="fill" /> {t('water.title')}
        </div>
        <span className="text-sm font-bold text-[#65A30D]">
          {state.water}/8 {t('water.glasses')}
        </span>
      </div>
      <div className="mt-4 flex gap-1.5">
        {Array.from({ length: 8 }, (_, i) => (
          <button
            key={i}
            onClick={() => update({ water: state.water === i + 1 ? i : i + 1 })}
            aria-label={`Glass ${i + 1}`}
            className={`flex h-12 flex-1 items-center justify-center rounded-xl transition ${
              i < state.water ? 'bg-[#84CC16] text-white' : 'bg-[#F3F4F6] text-[#9CA3AF]'
            }`}
          >
            <Drop size={20} weight={i < state.water ? 'fill' : 'regular'} />
          </button>
        ))}
      </div>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
        <div className="h-full rounded-full bg-[#84CC16] transition-all" style={{ width: `${(state.water / 8) * 100}%` }} />
      </div>
      <p className="mt-2 text-xs text-[#6B7280]">{t('water.hint')}</p>
    </section>
  )

  const breathingCard = (
    <section className="rounded-3xl bg-[#111827] p-5 text-white shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold">
          <Wind size={20} className="text-[#A3E635]" /> {t('breathing.title')}
        </div>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-bold text-[#A3E635]">
          {state.sessionsToday} {t('breathing.sessionsToday')}
        </span>
      </div>
      <p className="mt-1 text-sm text-white/60">{t('breathing.subtitle')}</p>

      <div className="mt-5 flex flex-col items-center">
        <div
          className={`flex h-36 w-36 items-center justify-center rounded-full bg-[#A3E635] text-[#111827] ${
            breath.running && !breath.paused ? 'breathe-glow' : ''
          }`}
          style={{
            transform: breath.running && breath.phase === 'in' ? 'scale(1.28)' : 'scale(1)',
            transition: 'transform 4s ease-in-out',
          }}
        >
          <div className="text-center">
            <div className="text-lg font-extrabold leading-tight">
              {breath.done
                ? t('breathing.done')
                : breath.running
                  ? t(breath.phase === 'in' ? 'breathing.in' : 'breathing.out')
                  : t('breathing.ready')}
            </div>
            <div className="mt-0.5 text-xs font-semibold opacity-70">
              {breath.running
                ? `${t('breathing.breathOf')} ${Math.min(breath.count + 1, TOTAL_BREATHS)} ${t('breathing.ofFive')}`
                : t('breathing.tapStart')}
            </div>
          </div>
        </div>

        {/* Breath progress dots */}
        <div className="mt-4 flex gap-2">
          {Array.from({ length: TOTAL_BREATHS }, (_, i) => (
            <span
              key={i}
              className={`h-2.5 w-2.5 rounded-full ${
                i < breath.count || (breath.done && i < TOTAL_BREATHS) ? 'bg-[#A3E635]' : 'bg-white/25'
              }`}
            />
          ))}
        </div>

        {breath.done && <p className="mt-4 text-center text-sm text-[#D9F99D]">{t('breathing.complete')}</p>}

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {!breath.running ? (
            <button
              onClick={startBreathing}
              className="flex items-center gap-1.5 rounded-full bg-[#A3E635] px-5 py-2.5 text-sm font-bold text-[#111827]"
            >
              <Play size={16} weight="fill" /> {t('breathing.start')}
            </button>
          ) : (
            <>
              <button
                onClick={() => setBreath((b) => ({ ...b, paused: !b.paused }))}
                className="flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#111827]"
              >
                {breath.paused ? <Play size={16} weight="fill" /> : <Pause size={16} weight="fill" />}
                {breath.paused ? t('breathing.resume') : t('breathing.pause')}
              </button>
              <button
                onClick={stopBreathing}
                className="flex items-center gap-1.5 rounded-full bg-white/15 px-5 py-2.5 text-sm font-bold text-white"
              >
                <Stop size={16} weight="fill" /> {t('breathing.stop')}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  )

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#111827]">
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-[#0F0F0F] p-5 text-white md:flex">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#A3E635] text-[#111827]">
              <Heartbeat size={24} weight="fill" />
            </span>
            <div>
              <div className="text-xl font-extrabold tracking-tight">Carevo</div>
              <div className="text-[11px] text-white/50">{t('app.tagline')}</div>
            </div>
          </div>

          <nav className="mt-8 space-y-1">
            {navItems.map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                onClick={() => setView(id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${
                  view === id ? 'bg-[#A3E635] text-[#111827]' : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon size={20} weight={view === id ? 'fill' : 'regular'} />
                {label}
              </button>
            ))}
          </nav>

          <div className="mt-auto rounded-2xl bg-white/5 p-4">
            <p className="text-sm font-bold">{t('header.patient')}</p>
            <p className="mt-0.5 text-xs text-white/50">{t('header.patientId')}</p>
            <span className="mt-3 inline-block rounded-full bg-[#A3E635]/15 px-2.5 py-1 text-[11px] font-bold text-[#A3E635]">
              {t('app.demo')}
            </span>
          </div>
        </aside>

        {/* Main */}
        <div className="min-w-0 flex-1">
          {/* Mobile top bar */}
          <div className="flex items-center justify-between bg-[#0F0F0F] px-4 py-3 text-white md:hidden">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#A3E635] text-[#111827]">
                <Heartbeat size={18} weight="fill" />
              </span>
              <span className="text-lg font-extrabold">Carevo</span>
            </div>
            <button
              onClick={toggleLang}
              className="rounded-full border border-white/25 px-3 py-1.5 text-xs font-bold"
              aria-label="Switch language"
            >
              {lang === 'en' ? 'عربي' : 'EN'}
            </button>
          </div>
          {/* Mobile nav */}
          <nav className="flex gap-2 overflow-x-auto bg-white px-4 py-2.5 shadow-sm md:hidden">
            {navItems.map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                onClick={() => setView(id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                  view === id ? 'bg-[#111827] text-white' : 'bg-[#F3F4F6] text-[#4B5563]'
                }`}
              >
                <Icon size={15} />
                {label}
              </button>
            ))}
          </nav>

          <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
            {/* Header */}
            <header className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[13px] font-semibold text-[#6B7280]">{dateStr}</p>
                <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
                  {t('header.greeting')}, {t('header.patient')}
                </h1>
                <p className="mt-1 text-sm text-[#6B7280]">{t('header.subtitle')}</p>
              </div>
              <div className="hidden items-center gap-2 md:flex">
                <span className="rounded-full bg-[#ECFCCB] px-3 py-1.5 text-xs font-bold text-[#3F6212]">
                  {t('app.demo')}
                </span>
                <button
                  onClick={toggleLang}
                  className="flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white px-3.5 py-1.5 text-xs font-bold text-[#111827]"
                  aria-label="Switch language"
                >
                  <Globe size={15} /> {lang === 'en' ? 'عربي' : 'English'}
                </button>
              </div>
            </header>

            {view === 'overview' && (
              <div className="mt-6 space-y-5">
                {/* Vitals row */}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {/* Blood oxygen gauge */}
                  <section className="rounded-3xl bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold">
                        <Wind size={18} className="text-[#65A30D]" /> {t('vitals.spo2')}
                      </div>
                      <span className="rounded-full bg-[#ECFCCB] px-2.5 py-1 text-[11px] font-bold text-[#3F6212]">
                        {t('vitals.normal')}
                      </span>
                    </div>
                    <div className="mt-4 flex justify-center">
                      <Ring size={140} stroke={12} value={98} max={100} color="#84CC16">
                        <span className="text-3xl font-extrabold">98.0%</span>
                        <span className="text-[11px] font-semibold text-[#6B7280]">{t('vitals.spo2Label')}</span>
                      </Ring>
                    </div>
                    <p className="mt-3 text-center text-xs text-[#6B7280]">{t('vitals.spo2Note')}</p>
                  </section>

                  {/* Steps ring */}
                  <section className="rounded-3xl bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold">
                        <Footprints size={18} className="text-[#65A30D]" /> {t('vitals.steps')}
                      </div>
                      <span className="text-xs font-bold text-[#6B7280]">{stepsPct}%</span>
                    </div>
                    <div className="mt-4 flex justify-center">
                      <Ring size={140} stroke={12} value={2140} max={9000} color="#111827">
                        <span className="text-2xl font-extrabold">2,140</span>
                        <span className="text-[11px] font-semibold text-[#6B7280]">{t('vitals.stepsOf')}</span>
                      </Ring>
                    </div>
                    <p className="mt-3 text-center text-xs text-[#6B7280]">
                      {t('vitals.stepsGoal')}: 9,000
                    </p>
                  </section>

                  {/* Live pulse + ECG */}
                  <section className="rounded-3xl bg-[#111827] p-5 text-white shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold">
                        <Heartbeat size={18} className="text-[#A3E635]" weight="fill" /> {t('vitals.pulse')}
                      </div>
                      <span className="flex items-center gap-1.5 rounded-full bg-[#A3E635]/15 px-2.5 py-1 text-[11px] font-bold text-[#A3E635]">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-[#A3E635]" />
                        {t('vitals.live')}
                      </span>
                    </div>
                    <div className="mt-3 flex items-end gap-2">
                      <span className="text-4xl font-extrabold tabular-nums">{pulse}</span>
                      <span className="pb-1 text-sm font-semibold text-white/60">{t('vitals.bpm')}</span>
                    </div>
                    <div className="mt-3 overflow-hidden rounded-2xl bg-white/5">
                      <svg viewBox="0 0 600 80" className="h-16 w-full" preserveAspectRatio="none" aria-hidden="true">
                        <g className="ecg-track">
                          <path d={ECG_BEAT} fill="none" stroke="#A3E635" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                          <g transform="translate(300 0)">
                            <path d={ECG_BEAT} fill="none" stroke="#A3E635" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                          </g>
                        </g>
                      </svg>
                    </div>
                    <p className="mt-2 text-xs text-white/50">62–66 {t('vitals.bpm')}</p>
                  </section>

                  {/* HRV */}
                  <section className="rounded-3xl bg-white p-5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold">
                        <Pulse size={18} className="text-[#65A30D]" /> {t('vitals.hrv')}
                      </div>
                      <span className="rounded-full bg-[#ECFCCB] px-2.5 py-1 text-[11px] font-bold text-[#3F6212]">
                        {t('vitals.normal')}
                      </span>
                    </div>
                    <div className="mt-4">
                      <span className="text-4xl font-extrabold">49</span>
                      <span className="ms-1 text-sm font-semibold text-[#6B7280]">ms</span>
                    </div>
                    <p className="mt-1 text-sm text-[#6B7280]">{t('vitals.hrvLabel')}</p>
                    <div className="mt-4 flex h-12 items-end gap-1.5">
                      {[38, 44, 41, 49, 46, 52, 49].map((v, i) => (
                        <div
                          key={i}
                          className={`flex-1 rounded-t-md ${i === 6 ? 'bg-[#84CC16]' : 'bg-[#D9F99D]'}`}
                          style={{ height: `${(v / 52) * 100}%` }}
                          title={`${v} ms`}
                        />
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-[#6B7280]">{t('vitals.hrvNote')}</p>
                  </section>
                </div>

                {/* Breathing + water */}
                <div className="grid gap-4 lg:grid-cols-2">
                  {breathingCard}
                  <div className="space-y-4">
                    {waterCard}
                    {/* Next appointment highlight */}
                    <section className="rounded-3xl bg-white p-5 shadow-sm">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-bold">
                          <CalendarCheck size={18} className="text-[#65A30D]" /> {t('appointments.next')}
                        </div>
                        {statusBadge(apptStatus(nextAppt.id))}
                      </div>
                      <p className="mt-3 text-lg font-extrabold">{nextAppt.doctor}</p>
                      <p className="text-sm text-[#6B7280]">
                        {t(nextAppt.typeKey)} · {nextAppt.date} · {nextAppt.time}
                      </p>
                      <div className="mt-4 flex gap-2">
                        {apptStatus(nextAppt.id) !== 'confirmed' && (
                          <button
                            onClick={() => setApptStatus(nextAppt.id, 'confirmed')}
                            className="flex items-center gap-1 rounded-full bg-[#84CC16] px-4 py-2 text-xs font-bold text-[#111827]"
                          >
                            <Check size={14} weight="bold" /> {t('appointments.confirm')}
                          </button>
                        )}
                        {apptStatus(nextAppt.id) !== 'cancelled' && (
                          <button
                            onClick={() => setApptStatus(nextAppt.id, 'cancelled')}
                            className="flex items-center gap-1 rounded-full bg-[#F3F4F6] px-4 py-2 text-xs font-bold text-[#991B1B]"
                          >
                            <X size={14} weight="bold" /> {t('appointments.cancel')}
                          </button>
                        )}
                        <button
                          onClick={() => setView('appointments')}
                          className="rounded-full border border-[#E5E7EB] px-4 py-2 text-xs font-bold"
                        >
                          {t('common.viewAll')}
                        </button>
                      </div>
                    </section>
                  </div>
                </div>

                {/* Appointments + medications */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-extrabold">{t('appointments.title')}</h2>
                      <button onClick={() => setView('appointments')} className="text-xs font-bold text-[#65A30D]">
                        {t('common.viewAll')}
                      </button>
                    </div>
                    {APPOINTMENTS.map(appointmentCard)}
                  </section>
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-extrabold">{t('medications.title')}</h2>
                      <span className="text-xs font-bold text-[#6B7280]">
                        {medsTakenCount}/{MEDS.length} {t('medications.taken')}
                      </span>
                    </div>
                    {medsTakenCount === MEDS.length && (
                      <p className="rounded-2xl bg-[#ECFCCB] px-4 py-2.5 text-sm font-semibold text-[#3F6212]">
                        {t('medications.allTaken')}
                      </p>
                    )}
                    {MEDS.map(medicationRow)}
                  </section>
                </div>
              </div>
            )}

            {view === 'records' && (
              <div className="mt-6 space-y-3">
                <h2 className="text-xl font-extrabold">{t('records.title')}</h2>
                <p className="-mt-1 text-sm text-[#6B7280]">{t('records.subtitle')}</p>
                {RECORDS.map((r) => (
                  <div key={r.id} className="rounded-3xl bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ECFCCB] text-[#3F6212]">
                        <ClipboardText size={22} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold">{t(r.titleKey)}</p>
                        <p className="text-sm text-[#6B7280]">
                          {t('records.date')}: {r.date} · {t('records.doctor')}: {r.doctor}
                        </p>
                      </div>
                      <button
                        onClick={() => setOpenRecord(openRecord === r.id ? null : r.id)}
                        className="rounded-full bg-[#111827] px-4 py-2 text-xs font-bold text-white"
                      >
                        {openRecord === r.id ? t('records.hide') : t('records.view')}
                      </button>
                    </div>
                    {openRecord === r.id && (
                      <p className="mt-4 rounded-2xl bg-[#F7F7F5] p-4 text-sm leading-relaxed text-[#4B5563]">
                        {t(r.detailsKey)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {view === 'appointments' && (
              <div className="mt-6 space-y-3">
                <h2 className="text-xl font-extrabold">{t('appointments.title')}</h2>
                <p className="-mt-1 text-sm text-[#6B7280]">{t('appointments.subtitle')}</p>
                {APPOINTMENTS.map(appointmentCard)}
              </div>
            )}

            {view === 'medications' && (
              <div className="mt-6 space-y-3">
                <h2 className="text-xl font-extrabold">{t('medications.title')}</h2>
                <p className="-mt-1 text-sm text-[#6B7280]">{t('medications.subtitle')}</p>
                {medsTakenCount === MEDS.length && (
                  <p className="rounded-2xl bg-[#ECFCCB] px-4 py-2.5 text-sm font-semibold text-[#3F6212]">
                    {t('medications.allTaken')}
                  </p>
                )}
                {MEDS.map(medicationRow)}
              </div>
            )}

            {view === 'lab' && (
              <div className="mt-6 space-y-3">
                <h2 className="text-xl font-extrabold">{t('lab.title')}</h2>
                <p className="-mt-1 text-sm text-[#6B7280]">{t('lab.subtitle')}</p>
                <div className="overflow-hidden rounded-3xl bg-white shadow-sm">
                  <table className="w-full text-start text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E7EB] bg-[#F7F7F5] text-xs text-[#6B7280]">
                        <th className="px-5 py-3 text-start font-bold">{t('lab.test')}</th>
                        <th className="px-5 py-3 text-start font-bold">{t('lab.result')}</th>
                        <th className="hidden px-5 py-3 text-start font-bold sm:table-cell">{t('lab.range')}</th>
                        <th className="px-5 py-3 text-start font-bold">{t('lab.status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {LAB_ROWS.map((row) => (
                        <tr key={row.id} className="border-b border-[#F3F4F6] last:border-0">
                          <td className="px-5 py-4 font-bold">{t(row.nameKey)}</td>
                          <td className="px-5 py-4 font-semibold">{row.value}</td>
                          <td className="hidden px-5 py-4 text-[#6B7280] sm:table-cell">{row.range}</td>
                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                row.status === 'normal'
                                  ? 'bg-[#ECFCCB] text-[#3F6212]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                              }`}
                            >
                              {t(`lab.${row.status}`)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-[#6B7280]">
                  {t('lab.vitaminD')}: {t('lab.low')} — {t('lab.range')} 30–100 ng/mL
                </p>
              </div>
            )}

            {view === 'settings' && (
              <div className="mt-6 max-w-2xl space-y-4">
                <h2 className="text-xl font-extrabold">{t('settings.title')}</h2>
                <p className="-mt-1 text-sm text-[#6B7280]">{t('settings.subtitle')}</p>
                <section className="rounded-3xl bg-white p-5 shadow-sm">
                  <h3 className="font-bold">{t('settings.language')}</h3>
                  <p className="mt-1 text-sm text-[#6B7280]">{t('settings.languageNote')}</p>
                  <div className="mt-3 flex gap-2">
                    {(['en', 'ar'] as Lang[]).map((l) => (
                      <button
                        key={l}
                        onClick={() => setLang(l)}
                        className={`rounded-full px-5 py-2 text-sm font-bold ${
                          lang === l ? 'bg-[#111827] text-white' : 'bg-[#F3F4F6] text-[#111827]'
                        }`}
                      >
                        {l === 'en' ? 'English' : 'العربية'}
                      </button>
                    ))}
                  </div>
                </section>
                <section className="rounded-3xl bg-white p-5 shadow-sm">
                  <h3 className="font-bold">{t('settings.about')}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#6B7280]">{t('settings.aboutText')}</p>
                </section>
                <section className="rounded-3xl bg-white p-5 shadow-sm">
                  <h3 className="font-bold">{t('settings.reset')}</h3>
                  {resetNote && (
                    <p className="mt-2 rounded-xl bg-[#ECFCCB] px-3 py-2 text-sm font-semibold text-[#3F6212]">
                      {t('settings.resetDone')}
                    </p>
                  )}
                  <button
                    onClick={() => {
                      setState(DEFAULTS)
                      setBreath(BREATH_IDLE)
                      sessionCounted.current = false
                      setResetNote(true)
                    }}
                    className="mt-3 flex items-center gap-1.5 rounded-full bg-[#FEE2E2] px-4 py-2.5 text-sm font-bold text-[#991B1B]"
                  >
                    <ArrowCounterClockwise size={16} weight="bold" /> {t('settings.reset')}
                  </button>
                </section>
              </div>
            )}

            <footer className="mt-10 pb-4 text-center text-[11px] text-[#9CA3AF]">{t('footer.note')}</footer>
          </main>
        </div>
      </div>
    </div>
  )
}
