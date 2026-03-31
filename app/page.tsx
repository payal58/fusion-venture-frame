'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';

import { useAuth } from '@/lib/auth';

const fadeUp = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
};

export default function Home() {
  const { user, loading } = useAuth();
  const year = new Date().getFullYear();

  return (
    <main className="min-h-[calc(100vh-3.5rem)]">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-[#e8ecf2] bg-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_60%_at_10%_0%,rgba(30,95,142,0.12),transparent)]" />
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-2 md:items-center md:gap-12 md:px-6 md:py-20">
        <motion.div
            initial="initial"
            animate="animate"
            variants={{ initial: {}, animate: { transition: { staggerChildren: 0.07 } } }}
            className="max-w-xl"
          >
            <motion.span
              variants={fadeUp}
          transition={{ duration: 0.4 }}
              className="inline-flex rounded-full border border-[#1E5F8E]/20 bg-[#e8f4fc] px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#1E5F8E]"
            >
              Applications open
            </motion.span>
            <motion.h1
              variants={fadeUp}
              transition={{ duration: 0.45 }}
              className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-[#062C4A] md:text-5xl"
            >
              Empowering the next generation of{' '}
              <span className="bg-gradient-to-r from-[#1E5F8E] to-[#062C4A] bg-clip-text text-transparent">
                visionary entrepreneurs
              </span>
              .
            </motion.h1>
            <motion.p
              variants={fadeUp}
              transition={{ duration: 0.45 }}
              className="mt-5 text-lg leading-relaxed text-[#555555] md:text-xl"
            >
              Fusion & VentureFrame help you validate your idea, measure readiness, and execute with a clear checklist,
              roadmap, and expert feedback — without the noise.
            </motion.p>
            <motion.div
              variants={fadeUp}
              transition={{ duration: 0.45 }}
              className="mt-8 flex flex-wrap gap-3"
            >
              <Link href={user ? '/dashboard' : '/signup'} className="vf-btn-primary px-8 py-3 text-base shadow-lg">
                Start your journey
              </Link>
              <Link href="/login" className="vf-btn-outline px-8 py-3 text-base">
                View programs →
              </Link>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5 }}
            className="relative"
          >
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[#e8ecf2] bg-gradient-to-br from-[#1E5F8E] via-[#0F4C75] to-[#062C4A] shadow-[0_24px_60px_rgba(6,44,74,0.2)]">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_30%,rgba(242,208,22,0.15),transparent)]" />
              <div className="absolute inset-0 flex items-center justify-center p-8">
                <div className="rounded-2xl bg-white/95 p-6 shadow-xl ring-1 ring-[#062C4A]/10">
        <Image
          src="/fusion-logo.png"
          alt="Fusion Entrepreneurship & Leadership Network"
                    width={260}
                    height={72}
                    className="h-16 w-auto object-contain"
                  />
                  <p className="mt-4 text-center text-sm font-semibold text-[#062C4A]">500+ founders building with structure</p>
                  <div className="mt-3 flex justify-center -space-x-2">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#e8f4fc] text-xs font-bold text-[#1E5F8E]"
                      >
                        {String.fromCharCode(65 + i)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
        </motion.div>
        </div>
      </section>

      {/* Programs */}
      <section className="border-b border-[#e8ecf2] bg-[#fafbfc] py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-[#062C4A] md:text-3xl">Our programs</h2>
              <p className="mt-2 max-w-xl text-[#666666]">Structured tracks that meet you where you are — from idea to revenue.</p>
            </div>
            <Link href={user ? '/dashboard' : '/signup'} className="text-sm font-semibold text-[#1E5F8E] hover:underline">
              Explore all tracks →
            </Link>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                title: 'Founder Accelerator',
                body: 'Diagnostic assessment, personalized roadmap, and consultant-aligned tasks.',
                href: user ? '/questionnaire' : '/signup',
              },
              {
                title: 'Readiness & evidence',
                body: 'Upload proof, track approvals, and close the loop on what investors want to see.',
                href: user ? '/tasks' : '/signup',
              },
              {
                title: 'Strategy canvas',
                body: 'Map your business model and get AI-grounded feedback tied to your saved context.',
                href: user ? '/canvas' : '/signup',
              },
            ].map((p) => (
              <div key={p.title} className="vf-card-interactive flex flex-col p-6">
                <div className="mb-4 h-11 w-11 rounded-xl bg-[#062C4A]" aria-hidden />
                <h3 className="text-lg font-bold text-[#062C4A]">{p.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-[#666666]">{p.body}</p>
                <ul className="mt-4 space-y-2 text-sm text-[#555555]">
                  <li className="flex gap-2">
                    <span className="text-[#1E5F8E]">✓</span> Stage-based guidance
                  </li>
                  <li className="flex gap-2">
                    <span className="text-[#1E5F8E]">✓</span> Clear next actions
                  </li>
                </ul>
                <Link href={p.href} className="vf-btn-outline mt-6 w-full justify-center py-2.5 text-sm">
                  Learn more
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="bg-[#062C4A] py-16 text-white md:py-20">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { n: '2.5k+', l: 'Active members' },
              { n: '$450M+', l: 'Capital raised (network)' },
              { n: '120+', l: 'Mentor sessions / quarter' },
              { n: '94%', l: 'Founders who finish intake' },
            ].map((s) => (
              <div key={s.l} className="text-center lg:text-left">
                <p className="text-4xl font-extrabold text-[#F2D016] md:text-5xl">{s.n}</p>
                <p className="mt-2 text-sm font-medium text-white/85">{s.l}</p>
              </div>
            ))}
          </div>
          <div className="mt-14 grid gap-8 rounded-2xl border border-white/10 bg-white/5 p-8 md:grid-cols-2 md:items-center md:p-10">
            <div>
              <span className="text-5xl font-serif leading-none text-[#F2D016]">&ldquo;</span>
              <p className="mt-2 text-lg leading-relaxed text-white/95">
                The diagnostic forced clarity we were avoiding — and the roadmap made execution feel possible.
              </p>
              <p className="mt-4 text-sm font-semibold text-[#F2D016]">Avery Chen</p>
              <p className="text-xs text-white/70">Founder, B2B SaaS</p>
            </div>
            <div className="flex aspect-video items-center justify-center rounded-xl bg-[#0F4C75]/80 text-[#F2D016]">
              <span className="rounded-full border-2 border-[#F2D016] px-6 py-3 text-sm font-bold uppercase tracking-wider">
                Play
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Insights */}
      <section className="border-b border-[#e8ecf2] py-16 md:py-20">
        <div className="mx-auto max-w-7xl px-4 md:px-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-[#062C4A] md:text-3xl">Latest insights</h2>
              <p className="mt-2 text-[#666666]">Strategy, traction, and product notes for builders.</p>
            </div>
            <span className="text-sm font-semibold text-[#1E5F8E]">Read all articles →</span>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              { tag: 'Strategy', title: 'How to narrate traction without vanity metrics', excerpt: 'Focus on learning velocity and decision quality.' },
              { tag: 'GTM', title: 'Finding your first 10 design partners', excerpt: 'A practical outreach cadence for B2B pilots.' },
              { tag: 'Product', title: 'Evidence that survives diligence', excerpt: 'What to upload when investors ask for proof.' },
            ].map((a) => (
              <article key={a.title} className="vf-card-interactive overflow-hidden">
                <div className="h-36 bg-gradient-to-br from-[#e8f4fc] to-[#f4f6f9]" />
                <div className="p-5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5F8E]">{a.tag}</p>
                  <h3 className="mt-2 font-bold text-[#062C4A]">{a.title}</h3>
                  <p className="mt-2 text-sm text-[#666666]">{a.excerpt}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CTA strip */}
      <section className="border-b border-[#e8ecf2] bg-[#e8f4fc]/60 py-12">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 md:flex-row md:px-6">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1E5F8E] text-xl text-[#F2D016]">
              →
            </span>
            <div>
              <p className="text-lg font-bold text-[#062C4A]">Ready to see your stage?</p>
              <p className="mt-1 text-sm text-[#555555]">Take the diagnostic and unlock your personalized checklist and roadmap.</p>
            </div>
          </div>
          <Link href={user ? '/questionnaire' : '/signup'} className="vf-btn-primary shrink-0 px-8 py-3 text-base">
            {loading ? 'Loading…' : user ? 'Continue assessment' : 'Create account'}
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#062C4A] py-12 text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 md:grid-cols-4 md:px-6">
          <div className="md:col-span-2">
            <Image src="/fusion-logo.png" alt="Fusion" width={160} height={48} className="h-10 w-auto object-contain opacity-95" />
            <p className="mt-4 max-w-sm text-sm text-white/75">
              VentureFrame is the readiness layer for Fusion founders — assessment, execution, and feedback in one place.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F2D016]/90">Programs</p>
            <ul className="mt-3 space-y-2 text-sm text-white/85">
              <li>
                <Link href={user ? '/questionnaire' : '/signup'} className="hover:text-[#F2D016]">
                  Diagnostic
                </Link>
              </li>
              <li>
                <Link href={user ? '/canvas' : '/signup'} className="hover:text-[#F2D016]">
                  Business canvas
                </Link>
              </li>
              <li>
                <Link href={user ? '/resources' : '/signup'} className="hover:text-[#F2D016]">
                  Resources
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F2D016]/90">Subscribe</p>
            <p className="mt-3 text-sm text-white/75">Updates for founders (coming soon).</p>
            <div className="mt-3 flex gap-2">
              <input
                type="email"
                placeholder="Email"
                className="vf-input max-w-[200px] border-white/20 bg-white/10 text-white placeholder:text-white/50"
                readOnly
                aria-label="Email (coming soon)"
              />
              <button type="button" className="vf-btn-primary shrink-0 px-4 py-2 text-sm">
                Join
              </button>
            </div>
          </div>
        </div>
        <div className="mx-auto mt-10 flex max-w-7xl flex-col items-center justify-between gap-3 border-t border-white/10 px-4 pt-8 text-xs text-white/60 md:flex-row md:px-6">
          <p>© {year} VentureFrame. All rights reserved.</p>
          <div className="flex gap-4">
            <span>Privacy</span>
            <span>Terms</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
