'use client';

import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { Review } from '@stoncrops/types';

function Stars({ n, className = 'w-5 h-5' }: { n: number; className?: string }) {
  return (
    <span className="inline-flex gap-0.5 text-burgundy-700" role="img" aria-label={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`${className} ${i <= Math.round(n) ? 'fill-current' : ''}`} aria-hidden />)}
    </span>
  );
}

export function CustomerReviews({ reviews }: { reviews: Review[] }) {
  const [formOpen, setFormOpen] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [botTrap, setBotTrap] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    // Bot trap check
    if (botTrap) {
      return;
    }

    if (!name.trim() || !comment.trim()) {
      setSubmitError('Please add your name and your review.');
      return;
    }

    if (comment.trim().length < 10) {
      setSubmitError('Please write at least 10 characters.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: name.trim(),
          rating,
          title: title.trim() || undefined,
          comment: comment.trim(),
          orderNumber: orderNumber.trim() || undefined,
          website_url: botTrap,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit review');
      }

      setSubmitSuccess(true);
      setName('');
      setTitle('');
      setComment('');
      setOrderNumber('');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setSubmitError(message);
    } finally {
      setSubmitting(false);
    }
  };

  const average = reviews.length > 0 ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : null;

  const label = 'block mb-1.5 text-[15px] font-semibold';
  const toggle = () => { setFormOpen(!formOpen); setSubmitSuccess(false); };

  return (
    <section id="reviews" className="bg-cream-50">
      <div className="px-5 sm:px-10 lg:px-14 py-16 lg:py-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="display text-[clamp(2rem,4.4vw,4rem)]">{reviews.length ? 'What buyers say' : 'Got yours? Tell us'}</h2>
            <p className="mt-4 text-lg text-obsidian-700 max-w-[46ch]">
              {average !== null
                ? <><Stars n={average} /> <strong className="ml-1 align-text-bottom tnum">{average.toFixed(1)}</strong> <span className="align-text-bottom">from {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}</span></>
                : 'There are no reviews yet. If you have worn it, tell other shoppers how it fits and feels.'}
            </p>
          </div>
          <button type="button" onClick={toggle} aria-expanded={formOpen} className="h-14 px-8 border-2 border-obsidian-950 text-lg font-bold hover:bg-obsidian-950 hover:text-white transition-colors">{formOpen ? 'Close' : 'Write a review'}</button>
        </div>

        {formOpen && (submitSuccess ? (
          <p role="status" className="mt-10 bg-white p-8 text-xl font-semibold">Thank you. We read each review before it goes on the site, so yours will show up soon.</p>
        ) : (
          <form onSubmit={handleSubmitReview} className="mt-10 bg-white p-5 sm:p-8 grid sm:grid-cols-2 gap-x-4 gap-y-5 max-w-3xl">
            {/* Hidden from people; only bots fill it in */}
            <input type="text" name="website_url" value={botTrap} onChange={(e) => setBotTrap(e.target.value)} className="hidden" tabIndex={-1} autoComplete="off" />
            <div className="sm:col-span-2" role="group" aria-label="Your rating">
              <p className={label}>Your rating</p>
              <div className="flex -ml-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button type="button" key={star} aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`} aria-pressed={rating === star} onClick={() => setRating(star)} className="w-12 h-12 flex items-center justify-center text-burgundy-700">
                    <Star className={`w-7 h-7 ${rating >= star ? 'fill-current' : ''}`} />
                  </button>
                ))}
              </div>
            </div>
            <div><label htmlFor="rv-name" className={label}>Your name</label><input id="rv-name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field" /></div>
            <div><label htmlFor="rv-order" className={label}>Order number (optional)</label><input id="rv-order" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} placeholder="SC-" className="field" /></div>
            <div className="sm:col-span-2"><label htmlFor="rv-title" className={label}>Headline (optional)</label><input id="rv-title" value={title} onChange={(e) => setTitle(e.target.value)} className="field" /></div>
            <div className="sm:col-span-2"><label htmlFor="rv-comment" className={label}>Your review</label><textarea id="rv-comment" required rows={4} value={comment} onChange={(e) => setComment(e.target.value)} className="field !h-auto py-3 leading-relaxed" /></div>
            {submitError && <p role="alert" className="sm:col-span-2 text-base font-medium text-burgundy-700">{submitError}</p>}
            <button type="submit" disabled={submitting} className="h-14 bg-obsidian-950 text-white text-lg font-bold hover:bg-burgundy-700 transition-colors disabled:opacity-50">{submitting ? 'Sending' : 'Send review'}</button>
          </form>
        ))}

        {reviews.length > 0 && (
          <ul className="mt-12 grid md:grid-cols-2 lg:grid-cols-3 gap-x-10">
            {reviews.map((rev) => (
              <li key={rev.id} className="py-7 border-t border-cream-300">
                <Stars n={rev.rating} className="w-4 h-4" />
                {rev.title && <h3 className="mt-3 text-lg font-bold">{rev.title}</h3>}
                <p className="mt-2 text-base leading-relaxed text-obsidian-700">{rev.comment}</p>
                <p className="mt-4 text-[15px]"><strong>{rev.customerName}</strong>, {new Date(rev.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}{rev.isVerifiedPurchase && <span className="block text-obsidian-600">Verified purchase</span>}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
