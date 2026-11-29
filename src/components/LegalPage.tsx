import type { ReactNode } from 'react';
import Link from 'next/link';
import Header from '@/components/Header';
import Footer from '@/components/Footer';

export type LegalSection = {
  title: string;
  content: ReactNode;
};

export default function LegalPage({
  eyebrow,
  title,
  intro,
  sections,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  sections: LegalSection[];
}) {
  return (
    <>
      <Header />
      <main className="min-h-screen bg-[#F5F0E8] px-4 pb-20 pt-32 text-[#27191A] dark:bg-[#11110F] dark:text-[#F5EDE4] sm:px-6 sm:pt-36">
        <article className="mx-auto max-w-4xl rounded-[2rem] border border-[#C5A46D]/40 bg-white/80 p-6 shadow-sm dark:bg-white/[.04] sm:p-10 md:p-14">
          <Link href="/" className="text-sm font-semibold text-[#8A0303] transition hover:underline dark:text-[#E0C27A]">← Back to Exousia &amp; Co.</Link>
          <p className="mt-8 text-xs font-bold uppercase tracking-[.28em] text-[#8A0303] dark:text-[#E0C27A]">{eyebrow}</p>
          <h1 className="mt-3 font-serif text-4xl leading-tight text-[#700404] dark:text-[#F2D89D] sm:text-5xl">{title}</h1>
          <p className="mt-5 text-sm leading-7 text-[#64534A] dark:text-[#D1C5B8]">{intro}</p>
          <p className="mt-3 text-xs text-[#75635A] dark:text-[#B7A99A]">Effective date: November 29, 2026</p>

          <div className="mt-10 space-y-8">
            {sections.map((section) => (
              <section key={section.title}>
                <h2 className="font-serif text-xl text-[#700404] dark:text-[#F2D89D]">{section.title}</h2>
                <div className="mt-3 space-y-3 text-sm leading-7 text-[#493735] dark:text-[#E6D9CE]">{section.content}</div>
              </section>
            ))}
          </div>
          <p className="mt-10 border-t border-[#8A0303]/15 pt-6 text-sm leading-7 text-[#64534A] dark:text-[#D1C5B8]">
            Questions? Email <a className="font-semibold text-[#8A0303] underline dark:text-[#E0C27A]" href="mailto:orders@exousiaandco.com">orders@exousiaandco.com</a>.
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
