import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { SavedPage } from './pages/Saved';
import { IssueStatusPage, IssuesPage, ReportIssuePage } from './pages/Issues';
import { OfflinePage } from './pages/SystemPages';
import { PosterPage, TagManagePage, TagScanPage, TagsPage } from './pages/Tags';
import { Layout } from './components/Layout';
import { PageLoader } from './components/ui/Spinner';
import { ConfigProvider } from './lib/config-context';
import { Home } from './pages/Home';
import { Browse } from './pages/Browse';
import { ItemDetail } from './pages/ItemDetail';
import { ReportForm } from './pages/ReportForm';
import { ClaimPage } from './pages/Claim';
import { ManagePage } from './pages/Manage';
import { About, Contact, Safety, Terms } from './pages/InfoPages';
import { HowItWorks } from './pages/HowItWorks';
import { NotFound } from './pages/NotFound';

// The staff area is loaded only when someone opens it, to keep the public site light on mobile data.
const AdminApp = lazy(() => import('./pages/admin/AdminApp'));

export function App() {
  return (
    <ConfigProvider>
      <Routes>
        <Route path="/admin/*" element={<Suspense fallback={<PageLoader />}><AdminApp /></Suspense>} />
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="browse" element={<Browse />} />
          <Route path="item/:ref" element={<ItemDetail />} />
          <Route path="report/lost" element={<ReportForm kind="lost" />} />
          <Route path="report/found" element={<ReportForm kind="found" />} />
          <Route path="lost" element={<Navigate to="/browse?kind=lost" replace />} />
          <Route path="found" element={<Navigate to="/browse?kind=found" replace />} />
          <Route path="saved" element={<SavedPage />} />
          <Route path="issues" element={<IssuesPage />} />
          <Route path="issues/:ref" element={<IssueStatusPage />} />
          <Route path="report/issue" element={<ReportIssuePage />} />
          <Route path="offline" element={<OfflinePage />} />
          <Route path="claim/:ref" element={<ClaimPage />} />
          <Route path="manage" element={<ManagePage />} />
          <Route path="manage/:ref" element={<ManagePage />} />
          <Route path="tags" element={<TagsPage />} />
          <Route path="t/:code" element={<TagScanPage />} />
          <Route path="tag/:code" element={<TagManagePage />} />
          <Route path="poster" element={<PosterPage />} />
          <Route path="about" element={<About />} />
          <Route path="how-it-works" element={<HowItWorks />} />
          <Route path="safety" element={<Safety />} />
          <Route path="contact" element={<Contact />} />
          <Route path="terms" element={<Terms />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </ConfigProvider>
  );
}
