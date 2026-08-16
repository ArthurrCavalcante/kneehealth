import React from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { Home, Dumbbell, Utensils, HeartPulse } from 'lucide-react';

const Layout: React.FC = () => {
  return (
    <div className="app-container">
      <main className="content-area">
        <Outlet />
      </main>
      
      <nav className="bottom-nav">
        <NavLink 
          to="/" 
          className={({ isActive }: { isActive: boolean }) => `nav-item ${isActive ? 'active' : ''}`}
          end
        >
          <Home size={24} />
          <span>Início</span>
        </NavLink>
        <NavLink 
          to="/treinos" 
          className={({ isActive }: { isActive: boolean }) => `nav-item ${isActive ? 'active' : ''}`}
        >
          <Dumbbell size={24} />
          <span>Treino</span>
        </NavLink>
        <NavLink 
          to="/dieta" 
          className={({ isActive }: { isActive: boolean }) => `nav-item ${isActive ? 'active' : ''}`}
        >
          <Utensils size={24} />
          <span>Dieta</span>
        </NavLink>
        <NavLink 
          to="/triagem" 
          className={({ isActive }: { isActive: boolean }) => `nav-item ${isActive ? 'active' : ''}`}
        >
          <HeartPulse size={24} />
          <span>Triagem</span>
        </NavLink>
      </nav>
    </div>
  );
};

export default Layout;
