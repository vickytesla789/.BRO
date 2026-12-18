import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { GhostWindowApp } from './components/GhostWindowApp';
import { PdfViewerApp } from './components/PdfViewerApp';
import { installMobileWebBridge } from './utils/mobileBridge';
import './styles/viyana.css';

installMobileWebBridge();

const params = new URLSearchParams(window.location.search);
const isGhostWindow = params.get('ghost') === '1';
const pdfSourceUrl = params.get('pdf');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {pdfSourceUrl ? <PdfViewerApp pdfUrl={pdfSourceUrl} /> : isGhostWindow ? <GhostWindowApp /> : <App />}
  </React.StrictMode>
);
