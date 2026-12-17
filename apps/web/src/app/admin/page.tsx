import type { Metadata } from 'next';
import { AdminDashboard } from './AdminDashboard';

// Not linked from anywhere and not indexed; the data itself needs ADMIN_TOKEN.
export const metadata: Metadata = { title: 'Admin — Afterglow', robots: { index: false } };

export default function AdminPage() {
  return <AdminDashboard />;
}
