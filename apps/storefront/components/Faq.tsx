import { ChevronDown } from 'lucide-react';
import { FAQS } from '../lib/faqs';

export function Faq() {
  return (
    <section id="faq" className="py-16 md:py-24 bg-cream-50">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-obsidian-950 mb-8">
          Questions & Answers
        </h2>
        <div className="border-t border-cream-300">
          {FAQS.map((faq) => (
            <details key={faq.question} className="group border-b border-cream-300">
              <summary className="flex items-center justify-between gap-4 py-4 cursor-pointer list-none text-sm sm:text-base font-semibold text-obsidian-950 hover:text-burgundy-700 [&::-webkit-details-marker]:hidden">
                {faq.question}
                <ChevronDown className="w-4 h-4 shrink-0 text-obsidian-500 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="pb-5 text-sm text-obsidian-600 leading-relaxed">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
