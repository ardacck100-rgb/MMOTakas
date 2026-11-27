import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '../api/client';
import { useToast } from '../components/ui';

export default function Broadcast() {
  const toast = useToast();
  const [form, setForm] = useState({ title: '', body: '' });
  const m = useMutation({
    mutationFn: () => api<{ sent: number }>('/admin/broadcast', { method: 'POST', json: form }),
    onSuccess: (r) => {
      toast(`${r.sent} kullanıcıya gönderildi`);
      setForm({ title: '', body: '' });
    },
    onError: (e: Error) => toast(e.message, 'error'),
  });
  return (
    <>
      <div className="page-header"><h1>Duyuru Gönder</h1></div>
      <form className="card form" style={{ maxWidth: 640 }} onSubmit={(e) => { e.preventDefault(); if (confirm('Tüm aktif kullanıcılara gönderilsin mi?')) m.mutate(); }}>
        <p className="muted">Tüm aktif kullanıcıların bildirim kutusuna sistem duyurusu düşer (bakım, etkinlik, kural değişikliği vb.).</p>
        <label>Başlık<input required minLength={3} maxLength={80} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label>Mesaj<textarea required minLength={3} maxLength={400} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
        <button className="btn btn-primary" disabled={m.isPending}>📣 Gönder</button>
      </form>
    </>
  );
}
