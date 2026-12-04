import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../design/tokens.css';
import '../../design/icons.css';
import '../../design/components.css';
import './styles/app.css';
import App from './App';
import { registerServiceWorker } from './serviceWorker';

const root = document.getElementById('root');

if (!root) {
  throw new Error('App root element is missing');
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerServiceWorker();
