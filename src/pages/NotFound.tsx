import { LinkButton } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Misc';
import { useDocumentTitle } from '@/lib/hooks';

export function NotFound() {
  useDocumentTitle('Page not found');
  return (
    <div className="mx-auto max-w-2xl px-4 pt-12">
      <EmptyState title="We couldn’t find that page" action={<LinkButton to="/">Go to the home page</LinkButton>}>
        The link may be wrong or the page may have moved.
      </EmptyState>
    </div>
  );
}
