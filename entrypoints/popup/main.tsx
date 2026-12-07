import React from 'react';
import ReactDOM from 'react-dom/client';

import '@/assets/base.css';
import './popup.css';
import App from './App.tsx';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
