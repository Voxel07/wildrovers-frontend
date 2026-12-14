import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

import { AuthProvider } from './context/AuthProvider';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import theme from './theme';
import { DateLocalizationProvider } from './components/utils/DateFields';

import { initTelemetry } from './helper/telemetry';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <DateLocalizationProvider>
        <Router>
          <AuthProvider>
            <Routes>
              <Route path="/*" element={<App />} />
            </Routes>
          </AuthProvider>
        </Router>
      </DateLocalizationProvider>
    </ThemeProvider>
  </StrictMode>
);

// Monitoring starts after the first render, when the browser is idle, and only with consent.
initTelemetry();
