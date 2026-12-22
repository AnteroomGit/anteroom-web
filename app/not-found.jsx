import Header from './components/Header';
import PageHead from './components/PageHead';
import Footer from './components/Footer';

export default function NotFound() {
  return (
    <div className="ar-root">
      <Header tone="light" />
      <main>
        <PageHead align="center" title="Page not found" lead="That page doesn't exist. It may have moved." />
        <div className="ar-404">
          <a href="/" className="ar-btn-primary ar-btn-lg">Back to AnteRoom</a>
        </div>
      </main>
      <Footer />
    </div>
  );
}
