'use client';

import React, { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useStore } from '@/components/StoreProvider';

export default function ContactPage() {
  const { notify } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, orderNumber, message }),
      });
      setSent(true);
      setName('');
      setEmail('');
      setOrderNumber('');
      setMessage('');
      notify('Message received by TRAK studio support', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send message', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 md:px-8 py-14 space-y-8">
      <div className="border-b border-black/10 pb-6">
        <p className="text-xs font-medium text-[#575A63]">Studio Desk</p>
        <h1 className="font-display text-3xl font-bold mt-1">Contact TRAK</h1>
        <p className="text-sm text-[#575A63] mt-2">
          Questions about sizing, portfolio engineering architecture, or simulated orders? Leave a note below.
        </p>
      </div>

      {sent ? (
        <div className="bg-white border border-black/10 p-6 space-y-3">
          <p className="font-display text-lg font-semibold">Message Logged</p>
          <p className="text-sm text-[#575A63]">
            Your inquiry was persisted in MongoDB. Thank you for reviewing TRAK.
          </p>
          <button
            type="button"
            onClick={() => setSent(false)}
            className="min-h-10 px-4 border border-black/20 text-xs font-semibold"
          >
            Send Another Note
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white border border-black/10 p-6 space-y-4">
          <div>
            <label htmlFor="contact-name" className="block text-xs font-medium text-[#575A63] mb-1">Your Name</label>
            <input
              id="contact-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-11 px-3 border border-black/15 text-sm"
            />
          </div>
          <div>
            <label htmlFor="contact-email" className="block text-xs font-medium text-[#575A63] mb-1">Email</label>
            <input
              id="contact-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-11 px-3 border border-black/15 text-sm"
            />
          </div>
          <div>
            <label htmlFor="contact-order" className="block text-xs font-medium text-[#575A63] mb-1">
              Order Number (Optional)
            </label>
            <input
              id="contact-order"
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="TRK-2026-1001"
              className="w-full min-h-11 px-3 border border-black/15 text-sm font-mono"
            />
          </div>
          <div>
            <label htmlFor="contact-message" className="block text-xs font-medium text-[#575A63] mb-1">Message</label>
            <textarea
              id="contact-message"
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 border border-black/15 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-11 px-6 bg-[#0E0F12] text-white text-xs font-semibold"
          >
            {submitting ? 'Sending...' : 'Send Message'}
          </button>
        </form>
      )}
    </div>
  );
}
