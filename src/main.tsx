import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { installClientLogging } from './lib/clientLogger'
import './index.css'

installClientLogging();

createRoot(document.getElementById("root")!).render(<App />);
