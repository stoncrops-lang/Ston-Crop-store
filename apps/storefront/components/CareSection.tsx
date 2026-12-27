import React from 'react';
import { WASH_CARE_INSTRUCTIONS } from '@stoncrops/shared';

const FACTS = [
  ['Fabric', 'Loopnet, heavyweight'],
  ['Fit', 'Oversized, dropped shoulders'],
  ['Embroidery', 'Flowers on both sleeves, name on the chest'],
  ['Colours', 'Off-White and Jet Black'],
  ['Returns', 'Size exchange within 7 days'],
];

export function CareSection() {
  return (
    <section id="care" className="bg-obsidian-950 text-white">
      <div className="px-5 sm:px-10 lg:px-14 py-16 lg:py-24 grid lg:grid-cols-2 gap-12 lg:gap-16">
        <div>
          <h2 className="display text-3xl lg:text-4xl">What you get</h2>
          <dl className="mt-8 text-lg">
            {FACTS.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[7.5rem_1fr] gap-4 py-3.5 border-t border-obsidian-600"><dt className="text-cream-400">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
        </div>
        <div>
          <h2 className="display text-3xl lg:text-4xl">How to wash it</h2>
          <ul className="mt-8 text-lg">
            {WASH_CARE_INSTRUCTIONS.map((t) => <li key={t} className="py-3.5 border-t border-obsidian-600">{t}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}
