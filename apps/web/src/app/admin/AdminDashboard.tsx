'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AdminStats } from '@/server/db';
import type { ServiceUsage } from '@/server/services';

interface Data {
  stats: AdminStats;
  services: ServiceUsage[];
}

const KEY = 'afterglow.admin';

const ERRORS: Record<number, string> = {
  401: 'Şifre yanlış.',
  429: 'Çok fazla deneme. Bir saat sonra tekrar dene.',
  502: 'Veritabanı okunamadı. 0003 numaralı migration çalıştırıldı mı?',
  503: 'ADMIN_TOKEN ayarlanmamış (en az 8 karakter olmalı).',
};

const METRICS: Record<string, string> = {
  pageview: 'Sayfa görüntülenmesi (herkes)',
  query_anon: 'Sorgu (kimliksiz)',
  forecast: 'Tahmin',
  forecast_error: 'Tahmin hatası',
  geocode: 'Yer arama',
  geocode_error: 'Yer arama hatası',
  client_error: 'Tarayıcı hatası',
  subscribe_click: '"Bildirimleri aç" tıklaması',
};

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  if (rows.length === 0) return <p className="status">Henüz veri yok.</p>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tiles({ items }: { items: [string, string | number][] }) {
  return (
    <div className="tiles">
      {items.map(([label, value]) => (
        <div key={label} className="tile">
          <strong>{value}</strong>
          {label}
        </div>
      ))}
    </div>
  );
}

function Dashboard({ stats, services }: Data) {
  const { visitors: v, queries: q } = stats;
  const counters = stats.counters.filter((c) => !c.metric.startsWith('hour_'));
  const hours = stats.counters.filter((c) => c.metric.startsWith('hour_'));
  const peak = Math.max(1, ...hours.map((h) => h.total));
  return (
    <>
      <h2>Ziyaretçiler</h2>
      <Tiles
        items={[
          ['toplam', v.total],
          ['bugün', v.today],
          ['son 7 gün', v.week],
          ['son 30 gün', v.month],
          ['bugün yeni', v.newToday],
          ['bugün tekrar gelen', v.returningToday],
          ['birden çok gün gelen', v.returning],
          ['kimlik izni veren', v.identified],
          ['bildirim abonesi', stats.subscriptions],
        ]}
      />
      <p>
        İzin vermeyenler her gün yeni kişi sayılır: toplam biraz yüksek, tekrar gelen biraz düşük
        çıkar.
      </p>

      <h2>Sorgular</h2>
      <Tiles
        items={[
          ['toplam', q.total],
          ['bugün', q.today],
          ['kişi başı', v.total ? (q.total / v.total).toFixed(1) : '0'],
        ]}
      />

      <h2>Son 30 gün</h2>
      <Table
        head={['Gün', 'Ziyaretçi', 'Sorgu']}
        rows={[...stats.daily].reverse().map((d) => [d.day, d.visitors, d.queries])}
      />

      <h2>En çok sorgulanan yerler</h2>
      <Table
        head={['Yer', 'Konum', 'Kez']}
        rows={stats.places.map((p) => [p.name, `${p.lat}, ${p.lon}`, p.hits])}
      />

      <h2>En aktif ziyaretçiler</h2>
      <Table
        head={['#', 'Gün', 'Sorgu', 'Son geliş', 'Cihaz', 'Kimlik']}
        rows={stats.topVisitors.map((p, i) => [
          i + 1,
          p.days,
          p.queries,
          p.lastDay,
          p.device === 'mobile' ? 'telefon' : 'bilgisayar',
          p.persistent ? 'var' : 'yok',
        ])}
      />

      <h2>Cihaz ve dil</h2>
      <Table head={['Cihaz', 'Ziyaretçi']} rows={stats.devices.map((s) => [s.key, s.n])} />
      <Table head={['Dil', 'Ziyaretçi']} rows={stats.langs.map((s) => [s.key, s.n])} />

      <h2>Sorgu saatleri (İstanbul)</h2>
      <Table
        head={['Saat', 'Sorgu', '']}
        rows={hours.map((h) => [
          `${h.metric.slice(5)}:00`,
          h.total,
          '▇'.repeat(Math.ceil((h.total / peak) * 20)),
        ])}
      />

      <h2>Dış servisler ve ücretsiz limitler</h2>
      {services.map((s) => (
        <section key={s.name} className="tile">
          <h3>{s.name}</h3>
          <p>
            {s.plan}. {s.note}
          </p>
          {s.meters.map((m) => (
            <label key={m.label}>
              {m.label}: {m.used} / {m.limit} (%{((m.used / m.limit) * 100).toFixed(1)})
              <meter value={m.used} max={m.limit} high={m.limit * 0.7} optimum={0} />
            </label>
          ))}
        </section>
      ))}

      <h2>Sağlık</h2>
      <Table
        head={['Ölçüm', 'Bugün', 'Bu ay', 'Toplam', 'Ort. süre (ms)']}
        rows={counters.map((c) => [
          METRICS[c.metric] ?? c.metric,
          c.today,
          c.month,
          c.total,
          c.totalMs ? Math.round(c.totalMs / c.total) : '-',
        ])}
      />

      <h2>Bildirim işi (son 24 çalışma)</h2>
      <Table
        head={['Zaman', 'Abone', 'Sırası gelen', 'Gönderilen', 'Başarısız', 'Tahmin hatası']}
        rows={stats.jobs.map((j) => [
          new Date(j.ranAt).toLocaleString('tr-TR'),
          ...['scanned', 'due', 'notified', 'failed', 'forecastErrors'].map((k) =>
            Number(j.summary[k] ?? 0),
          ),
        ])}
      />

      <h2>Kullanıcı puanları</h2>
      <Table
        head={['Verilen puan (1–5)', 'Adet', 'Ortalama ham skorumuz']}
        rows={stats.ratings.map((r) => [r.rating, r.n, r.avgScore])}
      />
    </>
  );
}

export function AdminDashboard() {
  const [token, setToken] = useState('');
  const [data, setData] = useState<Data>();
  const [error, setError] = useState('');

  const load = useCallback(async (key: string) => {
    setError('');
    try {
      const res = await fetch('/api/admin/stats', {
        headers: { authorization: `Bearer ${key}` },
      });
      if (!res.ok) {
        setData(undefined);
        setError(ERRORS[res.status] ?? `Hata ${res.status}`);
        return;
      }
      setData((await res.json()) as Data);
      sessionStorage.setItem(KEY, key);
    } catch {
      setError('Bağlantı hatası.');
    }
  }, []);

  // Stays signed in until the tab is closed.
  useEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    if (saved) {
      setToken(saved);
      void load(saved);
    }
  }, [load]);

  return (
    <main className="page admin" lang="tr">
      <h1>Afterglow Admin</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(token);
        }}
      >
        <label>
          Şifre{' '}
          <input
            type="password"
            autoComplete="current-password"
            value={token}
            onChange={(e) => {
              setToken(e.target.value);
            }}
          />
        </label>{' '}
        <button type="submit" className="ghost">
          {data ? 'Yenile' : 'Gir'}
        </button>
      </form>
      {error && (
        <p className="status error" role="alert">
          {error}
        </p>
      )}
      {data && <Dashboard {...data} />}
    </main>
  );
}
