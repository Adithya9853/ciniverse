import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

interface RouterContextValue {
  path: string;
  search: string;
  navigate: (to: string, options?: { hash?: string; replace?: boolean }) => void;
}

const RouterContext = createContext<RouterContextValue>({
  path: '/',
  search: '',
  navigate: () => {},
});

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const cleaned = pathname.split('?')[0].split('#')[0];
  if (!cleaned || cleaned === '/') return '/';
  return cleaned.endsWith('/') ? cleaned.slice(0, -1) : cleaned;
}

function splitUrl(to: string): { path: string; search: string; hash: string } {
  const [beforeHash, rawHash = ''] = to.split('#');
  const [rawPath, rawQuery = ''] = beforeHash.split('?');
  return {
    path: normalizePath(rawPath || '/'),
    search: rawQuery ? `?${rawQuery}` : '',
    hash: rawHash ? `#${rawHash}` : '',
  };
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [search, setSearch] = useState<string>(() => window.location.search || '');

  useEffect(() => {
    const onPopState = () => {
      setPath(normalizePath(window.location.pathname));
      setSearch(window.location.search || '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: string, options?: { hash?: string; replace?: boolean }) => {
    const parsed = splitUrl(to);
    const hash = options?.hash ? `#${options.hash.replace(/^#/, '')}` : parsed.hash;
    const targetUrl = `${parsed.path}${parsed.search}${hash}`;
    const currentUrl = `${normalizePath(window.location.pathname)}${window.location.search || ''}${window.location.hash || ''}`;

    if (currentUrl !== targetUrl) {
      if (options?.replace) {
        window.history.replaceState({}, '', targetUrl);
      } else {
        window.history.pushState({}, '', targetUrl);
      }
      setPath(parsed.path);
      setSearch(parsed.search);
    }

    if (hash) {
      const id = hash.slice(1);
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  return (
    <RouterContext.Provider value={{ path, search, navigate }}>
      {children}
    </RouterContext.Provider>
  );
}

export function useRouter() {
  return useContext(RouterContext);
}
