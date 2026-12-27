import { Plus } from 'lucide-react';
import { FAQS } from '../lib/faqs';

export function Faq() {
  return (
    <section id="faq" className="bg-cream-200">
      <div className="px-5 sm:px-10 lg:px-14 py-16 lg:py-24 grid lg:grid-cols-[1fr_1.6fr] gap-8 lg:gap-16">
        <h2 className="display text-[clamp(2rem,4.4vw,4rem)]">Before you order</h2>
        <div className="border-t-2 border-obsidian-950">
          {FAQS.map((faq) => (
            <details key={faq.question} className="group border-b border-cream-400">
              <summary className="flex items-center justify-between gap-6 py-5 cursor-pointer list-none text-lg font-semibold [&::-webkit-details-marker]:hidden">
                {faq.question}
                <Plus className="w-5 h-5 shrink-0 transition-transform group-open:rotate-45" aria-hidden />
              </summary>
              <p className="pb-6 text-base text-obsidian-700 leading-relaxed max-w-[62ch]">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
