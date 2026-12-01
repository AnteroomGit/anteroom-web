import { privateMeta } from '../../lib/meta';

export const metadata = privateMeta('Admin');

export default function AdminLayout({ children }) {
  return children;
}
