import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './shared/components/Layout';
import Home from './features/dashboard/Home';
import Onboarding from './features/triagem/Onboarding';
import Treinos from './features/treinos/Treinos';
import Dieta from './features/nutricao/Dieta';
import Triagem from './features/triagem/Triagem';

import { ErrorBoundary } from './shared/components/ErrorBoundary';

// Placeholder genérico para rotas não construídas
const Placeholder = ({ title }: { title: string }) => (
  <div style={{ padding: '20px' }}>
    <h1>{title}</h1>
    <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>Em construção...</p>
  </div>
);

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/" element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="treinos" element={<Treinos />} />
            <Route path="dieta" element={<Dieta />} />
            <Route path="triagem" element={<Triagem />} />
            <Route path="perfil" element={<Placeholder title="Meu Perfil" />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
};

export default App;
