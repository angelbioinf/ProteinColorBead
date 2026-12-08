import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { AppProvider } from "@/context/AppContext";
import Layout from "@/components/layout/Layout";
import Home from "@/pages/Home";
import Visualizer from "@/pages/Visualizer";
import Methodology from "@/pages/Methodology";
import Documentation from "@/pages/Documentation";
import About from "@/pages/About";
import Privacy from "@/pages/Privacy";
import License from "@/pages/License";
import { BASE_PATH } from "@/lib/basePath";

function App() {
  return (
    <AppProvider>
      <BrowserRouter basename={BASE_PATH || undefined}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/visualizer" element={<Visualizer />} />
            <Route path="/methodology" element={<Methodology />} />
            <Route path="/docs" element={<Documentation />} />
            <Route path="/about" element={<About />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/license" element={<License />} />
            <Route path="*" element={<Home />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster position="bottom-right" richColors />
    </AppProvider>
  );
}

export default App;
