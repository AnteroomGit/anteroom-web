import { BUILD_STAMP, BUILD_TIME } from '../../lib/build';
import { privateMeta } from '../../lib/meta';
import Footer from '../components/Footer';
import Header from '../components/Header';
import PageHead from '../components/PageHead';

// Not for search engines: this page only exists so anyone can check which
// release is live.
export const metadata = privateMeta('Build version');

export default function Version() {
  return (
    <div className="ar-root">
      <Header tone="light" />
      <main>
        <PageHead eyebrow="For the team" title="Build version" lead="Which release is live on this address." />
        <div className="ar-prose">
          <p>Release: <strong>{BUILD_STAMP}</strong></p>
          <p>Built: <strong>{BUILD_TIME}</strong></p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
