'use client';

import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Clock,
  FileJson2,
  GitBranch,
  KeyRound,
  Layers,
  Moon,
  Share2,
  Sparkles,
  Sun,
} from 'lucide-react';
import Link from 'next/link';
import { useLocale } from '@/components/locale-provider';
import { useTheme } from '@/components/theme-provider';
import { isSupabaseClientConfigured } from '@/lib/supabase/client';

const COPY = {
  id: {
    navFeatures: 'Fitur',
    navWorkflow: 'Alur Kerja',
    navApi: 'API',
    toggleTheme: 'Ubah tema',
    signIn: 'Masuk',
    openWorkspace: 'Buka Workspace',
    openPreview: 'Buka Preview Workspace',
    getStarted: 'Mulai Sekarang',
    viewOpenApi: 'Spesifikasi OpenAPI 3.1',
    badge: 'Task, Jadwal Rutin & Review Deliverable Terversi',
    heroTitle: 'Satu workspace personal untuk eksekusi tugas dan revisi deliverable yang rapi.',
    heroSubtitle:
      'Workloop menggabungkan daftar tugas harian, jadwal berulang berbasis zona waktu, portal review klien tanpa login, dan asisten AI human-in-the-loop dalam satu sistem API-first.',
    previewModeNote:
      'Mode Preview Lokal aktif — jelajahi workspace langsung dengan data demo tanpa setup database.',
    previewRoundTag: 'v2 · Ready for Review',
    previewTaskTitle: 'Landing Page & Funnel Checkout',
    previewProject: 'Client Portal Redesign',
    previewChecklistTitle: 'Checklist Revisi v2',
    previewItems: [
      { label: 'Sesuaikan hierarki CTA pada hero mobile', done: true },
      { label: 'Tambahkan ringkasan invoice PDF di konfirmasi', done: true },
      { label: 'Verifikasi webhook status pembayaran staging', done: false },
    ],
    previewShareLabel: 'Link Review Stakeholder',
    previewSharePath: '/r/k8m2... · Dilindungi PIN',
    previewAiStatus: 'Draft Card AI · Terverifikasi Owner',
    featuresHeading: 'Dibangun untuk solo operator, builder, dan workflow klien',
    featuresSubheading:
      'Setiap fitur dirancang cepat untuk triage harian sekaligus terstruktur saat deliverable direview bertahap.',
    features: [
      {
        title: 'Today Bento & Kanban 6-Tahap',
        desc: 'Triage tugas overdue, jatuh tempo hari ini, dan item revisi terbuka dari /today atau papan Kanban drag-and-drop di /board.',
        tag: '/today · /board',
      },
      {
        title: 'Putaran Revisi Terversi (v1, v2, ...)',
        desc: 'Catat changelog, preview URL, keputusan approve/revision, serta checklist revisi dengan konteks sourceNote per putaran.',
        tag: 'Versioned Rounds',
      },
      {
        title: 'Portal Stakeholder Tanpa Login',
        desc: 'Bagikan portal request (/p/[token]) dan review (/r/[token]) berproteksi PIN scrypt dan upload lampiran langsung ke Cloudflare R2.',
        tag: '/p/[token] · /r/[token]',
      },
      {
        title: 'Jadwal Berulang & Pengingat Multi-Kanal',
        desc: 'Aturan daily, weekly, dan monthly sadar zona waktu (Asia/Jakarta) dengan notifikasi in-app, FCM push, serta email transaksional.',
        tag: 'pg_cron · FCM · Email',
      },
      {
        title: 'Workloop AI Human-in-the-Loop + BYOK',
        desc: 'Asisten SSE dengan read tools dan Draft Confirmation Card yang dapat diedit sebelum disimpan, lengkap dengan BYOK AES-256-GCM.',
        tag: 'SSE · Draft Cards · SFT',
      },
      {
        title: 'API-First dengan OpenAPI 3.1 & API Key',
        desc: 'Otomatiskan alur kerja melalui endpoint /api/v1/* menggunakan Personal API Key berscope (wl_live_...) dan spesifikasi OpenAPI 3.1.',
        tag: '/api/v1/openapi.json',
      },
    ],
    workflowHeading: 'Dari brief mentah sampai deliverable disetujui',
    workflowSteps: [
      {
        step: '01',
        title: 'Tangkap Brief',
        desc: 'Input manual, portal request klien /p/[token], jadwal rutin, atau pecah chat mentah lewat Draft Card AI.',
      },
      {
        step: '02',
        title: 'Eksekusi & Lampirkan Bukti',
        desc: 'Kelola prioritas di Today & Board lalu unggah screenshot atau dokumen proof-of-work ke bucket R2 privat.',
      },
      {
        step: '03',
        title: 'Review & Iterasi v1 -> v2',
        desc: 'Kirim link /r/[token] ke stakeholder; feedback langsung tercatat sebagai checklist terstruktur hingga disetujui.',
      },
    ],
    footerTagline: 'Workspace personal API-first untuk tugas, jadwal rutin, dan revisi terversi.',
  },
  en: {
    navFeatures: 'Features',
    navWorkflow: 'Workflow',
    navApi: 'API',
    toggleTheme: 'Toggle theme',
    signIn: 'Sign In',
    openWorkspace: 'Open Workspace',
    openPreview: 'Open Preview Workspace',
    getStarted: 'Get Started',
    viewOpenApi: 'OpenAPI 3.1 Spec',
    badge: 'Task, Recurring Schedule & Versioned Deliverable Tracker',
    heroTitle: 'One focused workspace for daily execution and versioned deliverable reviews.',
    heroSubtitle:
      'Workloop brings together Today triage, timezone-aware recurring schedules, zero-login stakeholder review portals, and a human-in-the-loop AI assistant on an API-first core.',
    previewModeNote:
      'Local Preview Mode is active — explore the full workspace with in-memory demo data without database setup.',
    previewRoundTag: 'v2 · Ready for Review',
    previewTaskTitle: 'Landing Page & Checkout Funnel',
    previewProject: 'Client Portal Redesign',
    previewChecklistTitle: 'v2 Revision Checklist',
    previewItems: [
      { label: 'Refine mobile hero CTA visual hierarchy', done: true },
      { label: 'Include PDF invoice summary on confirmation', done: true },
      { label: 'Verify staging payment webhook status', done: false },
    ],
    previewShareLabel: 'Stakeholder Review Link',
    previewSharePath: '/r/k8m2... · PIN Protected',
    previewAiStatus: 'AI Draft Card · Owner Verified',
    featuresHeading: 'Built for solo operators, builders, and client deliverable loops',
    featuresSubheading:
      'Fast enough for daily triage yet structured when deliverables go through multi-round stakeholder review.',
    features: [
      {
        title: 'Today Bento & 6-Stage Kanban',
        desc: 'Triage overdue tasks, due-today work, and open revision items from /today or reorder stages on /board.',
        tag: '/today · /board',
      },
      {
        title: 'Versioned Revision Rounds (v1, v2, ...)',
        desc: 'Track changelogs, preview URLs, approve/revision decisions, and atomic checklist items with sourceNote context.',
        tag: 'Versioned Rounds',
      },
      {
        title: 'Zero-Login Stakeholder Portals',
        desc: 'Share PIN-protected intake (/p/[token]) and review (/r/[token]) portals with direct-to-R2 private attachments.',
        tag: '/p/[token] · /r/[token]',
      },
      {
        title: 'Recurring Schedules & Multi-Channel Alerts',
        desc: 'Timezone-aware daily, weekly, and monthly rules paired with in-app inbox, FCM push, and transactional email.',
        tag: 'pg_cron · FCM · Email',
      },
      {
        title: 'Human-in-the-Loop AI + BYOK',
        desc: 'Streaming SSE assistant with read-only tools, editable Draft Confirmation Cards, and AES-256-GCM encrypted BYOK.',
        tag: 'SSE · Draft Cards · SFT',
      },
      {
        title: 'API-First Core & OpenAPI 3.1 Spec',
        desc: 'Automate workflows across /api/v1/* using scoped Personal API Keys (wl_live_...) and machine-readable OpenAPI 3.1.',
        tag: '/api/v1/openapi.json',
      },
    ],
    workflowHeading: 'From raw brief to signed-off deliverable',
    workflowSteps: [
      {
        step: '01',
        title: 'Capture Briefs',
        desc: 'Create tasks manually, receive client requests via /p/[token], schedule recurring rules, or parse notes with AI.',
      },
      {
        step: '02',
        title: 'Execute & Attach Proof',
        desc: 'Prioritize on Today and Board while uploading screenshots and deliverables straight to private R2 storage.',
      },
      {
        step: '03',
        title: 'Review & Iterate v1 -> v2',
        desc: 'Share /r/[token] with stakeholders so feedback turns directly into actionable revision checklists until approved.',
      },
    ],
    footerTagline: 'API-first personal workspace for tasks, recurring schedules, and versioned revisions.',
  },
} as const;

const FEATURE_ICONS = [Layers, GitBranch, Share2, BellRing, Sparkles, FileJson2] as const;

export function LandingPage() {
  const { locale, toggleLocale, t } = useLocale();
  const { resolvedTheme, toggleTheme } = useTheme();
  const supabaseConfigured = isSupabaseClientConfigured();
  const copy = COPY[locale];

  const primaryHref = supabaseConfigured ? '/login?mode=signup' : '/today';
  const primaryLabel = supabaseConfigured ? copy.getStarted : copy.openPreview;

  return (
    <div className="min-h-screen bg-[var(--wl-bg)] text-[var(--wl-text)]">
      <header className="sticky top-0 z-30 border-b border-[var(--wl-border)] bg-[var(--wl-surface)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Layers className="size-4" />
            </span>
            <span className="text-sm font-semibold tracking-tight">Workloop</span>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-[var(--wl-muted)] md:flex">
            <a href="#features" className="hover:text-[var(--wl-text)]">
              {copy.navFeatures}
            </a>
            <a href="#workflow" className="hover:text-[var(--wl-text)]">
              {copy.navWorkflow}
            </a>
            <Link href="/api/v1/openapi.json" className="hover:text-[var(--wl-text)]">
              {copy.navApi}
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLocale}
              aria-label={t.common.switchLanguage}
              title={t.common.switchLanguage}
              className="mono-num rounded-md border border-[var(--wl-border)] px-2 py-1.5 text-[11px] font-semibold uppercase text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              {locale.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={copy.toggleTheme}
              title={copy.toggleTheme}
              className="rounded-md border border-[var(--wl-border)] p-1.5 text-[var(--wl-muted)] hover:bg-[var(--wl-elevated)] hover:text-[var(--wl-text)]"
            >
              {resolvedTheme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
            </button>
            <Link
              href={supabaseConfigured ? '/login' : '/today'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-700"
            >
              {supabaseConfigured ? copy.signIn : copy.openWorkspace}
              <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-6 sm:pt-16">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="mono-num inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                <Clock className="size-3" />
                {copy.badge}
              </span>

              <h1 className="mt-4 text-3xl font-semibold tracking-tight text-[var(--wl-text)] sm:text-4xl">
                {copy.heroTitle}
              </h1>

              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--wl-muted)] sm:text-base">
                {copy.heroSubtitle}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href={primaryHref}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
                >
                  {primaryLabel}
                  <ArrowRight className="size-4" />
                </Link>

                <Link
                  href={supabaseConfigured ? '/login' : '/api/v1/openapi.json'}
                  className="inline-flex items-center gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] px-4 py-2.5 text-sm font-medium text-[var(--wl-text)] transition hover:bg-[var(--wl-elevated)]"
                >
                  {supabaseConfigured ? copy.signIn : copy.viewOpenApi}
                </Link>
              </div>

              {!supabaseConfigured && (
                <p className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                  {copy.previewModeNote}
                </p>
              )}
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5 shadow-sm">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--wl-border)] pb-3">
                  <div>
                    <p className="text-[11px] font-medium text-[var(--wl-muted)]">
                      {copy.previewProject}
                    </p>
                    <h2 className="mt-0.5 text-sm font-semibold text-[var(--wl-text)]">
                      {copy.previewTaskTitle}
                    </h2>
                  </div>
                  <span className="mono-num rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                    {copy.previewRoundTag}
                  </span>
                </div>

                <div className="mt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--wl-muted)]">
                    {copy.previewChecklistTitle}
                  </p>
                  <ul className="mt-2.5 space-y-2">
                    {copy.previewItems.map((item) => (
                      <li
                        key={item.label}
                        className="flex items-start gap-2 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-bg)] px-3 py-2 text-xs"
                      >
                        <CheckCircle2
                          className={`mt-0.5 size-3.5 shrink-0 ${
                            item.done ? 'text-emerald-500' : 'text-[var(--wl-muted)]'
                          }`}
                        />
                        <span
                          className={
                            item.done
                              ? 'text-[var(--wl-muted)] line-through'
                              : 'text-[var(--wl-text)]'
                          }
                        >
                          {item.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[var(--wl-border)] pt-3 sm:grid-cols-2">
                  <div className="rounded-lg bg-[var(--wl-elevated)] px-3 py-2">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
                      {copy.previewShareLabel}
                    </p>
                    <p className="mono-num mt-0.5 flex items-center gap-1 text-[11px] text-[var(--wl-text)]">
                      <KeyRound className="size-3 text-indigo-500" />
                      {copy.previewSharePath}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[var(--wl-elevated)] px-3 py-2">
                    <p className="text-[10px] font-medium uppercase tracking-wide text-[var(--wl-muted)]">
                      Workloop AI
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[var(--wl-text)]">
                      <Sparkles className="size-3 text-indigo-500" />
                      {copy.previewAiStatus}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="features"
          className="border-t border-[var(--wl-border)] bg-[var(--wl-surface)]/50 py-14"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                {copy.featuresHeading}
              </h2>
              <p className="mt-2 text-sm text-[var(--wl-muted)]">{copy.featuresSubheading}</p>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {copy.features.map((item, idx) => {
                const Icon = FEATURE_ICONS[idx] ?? Layers;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                        <Icon className="size-4" />
                      </span>
                      <span className="mono-num rounded bg-[var(--wl-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--wl-muted)]">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="mt-3.5 text-sm font-semibold text-[var(--wl-text)]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--wl-muted)]">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section id="workflow" className="border-t border-[var(--wl-border)] py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
              {copy.workflowHeading}
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {copy.workflowSteps.map((step) => (
                <div
                  key={step.step}
                  className="rounded-xl border border-[var(--wl-border)] bg-[var(--wl-surface)] p-5"
                >
                  <span className="mono-num text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {step.step}
                  </span>
                  <h3 className="mt-2 text-sm font-semibold text-[var(--wl-text)]">{step.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--wl-muted)]">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--wl-border)] bg-[var(--wl-surface)] py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[var(--wl-muted)] sm:px-6">
          <div className="flex items-center gap-2">
            <Layers className="size-3.5 text-indigo-500" />
            <span className="font-semibold text-[var(--wl-text)]">Workloop</span>
            <span>·</span>
            <span>{copy.footerTagline}</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-[var(--wl-text)]">
              {copy.signIn}
            </Link>
            <Link href="/today" className="hover:text-[var(--wl-text)]">
              {copy.openWorkspace}
            </Link>
            <Link href="/api/v1/openapi.json" className="mono-num hover:text-[var(--wl-text)]">
              openapi.json
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
