import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import Portal from './Portal.tsx';

// The app lives under /app. Every other address, such as the old demo's, opens its first page.
if (!/^\/app(\/|$)/.test(location.pathname)) history.replaceState(null, '', `/app${location.search}${location.hash}`);

createRoot(document.getElementById('root')!).render(<StrictMode><Portal /></StrictMode>);
