import React from 'react';
import { createRoot } from 'react-dom/client';
import DocsPage from './DocsPage.jsx';
import './style.css';
import './docs.css';

createRoot(document.getElementById('root')).render(<DocsPage />);
